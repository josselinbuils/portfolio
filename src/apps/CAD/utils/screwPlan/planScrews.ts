import {
  type FeatureOf,
  type Point3,
  type SeatRef,
  type ThreadSize,
} from '../../types/Feature';
import { type Body } from '../../types/Model';
import { type BodySelection, type Selection } from '../../types/Selection';
import { THREADS } from '../fasteners';
import { formatMeasure } from '../formatMeasure';
import { add, cross, dot, subtract } from '../plane';
import { createSeatRef, resolveSeat } from '../topologyRefs';
import { findHoles, getHoleRange, type RoundHole } from './findHoles';
import {
  fitThread,
  getHoleViews,
  type HoleView,
  type ThreadFit,
  type Wall,
} from './fitThread';
import { findObstacles, type Frame } from './obstacles';
import { type PartsPlan, type PlacedPart, placeParts } from './placeParts';

/** The parts that go in a hole. */
export type PlannedScrew = {
  frame: Frame;
  parts: PlacedPart[];
  /** All the holes that the screw goes through. */
  walls: Wall[];
};

/** What the pointer goes through, until the first face. */
export type PointerRay = {
  direction: Point3;
  length: number;
  origin: Point3;
};

/** The settings are the ones of the first screw. */
export type ScrewsPlan = Omit<PartsPlan, 'hasRoom' | 'isMadeFor' | 'parts'> & {
  canHaveInsert: boolean;
  /** Some are like the ones that were picked. */
  hasOtherHoles: boolean;
  hasOtherSide: boolean;
  /** Undefined when the hole is not made for any of them. */
  proposedThread?: ThreadSize;
  screws: PlannedScrew[];
  thread: ThreadSize;
  /** The ones that go in the hole. */
  threads: ThreadSize[];
};

type BodyHole = { bodyId: string; hole: RoundHole };

/** A way to put the screw in a hole. */
type Placement = {
  fit: ThreadFit;
  plan: PartsPlan;
  thread: ThreadSize;
  view: HoleView;
};

/** Above, the hole is not made for the screw. */
const MAX_COST = 0.5;
/** Above, it is not worth choosing. */
const MAX_CHOICE_COST = 1.5;
const TOLERANCE = 0.01;

/** The hole that the pointer goes in, or whose wall, edge or place for a head is picked. */
export function findScrewHole(
  item: Selection | { kind: 'plane' | 'point' } | undefined,
  bodies: Body[],
  ray?: PointerRay,
): (BodySelection & { kind: 'face' }) | undefined {
  const { bodyId, hole } =
    (ray && findOpening(ray, bodies)) ?? findPickedHole(item, bodies) ?? {};

  if (!bodyId || !hole) {
    return;
  }
  const holes = findHoles(bodies.find(({ id }) => id === bodyId)!);
  const reach = 3 * hole.radius;
  // The place for a head may have been pointed at
  const screwHole = getNarrowest(
    holes.filter((other) => {
      const range = getHoleRange(other, hole);

      return range && range[0] < hole.length + reach && range[1] > -reach;
    }),
  )!;

  return { bodyId, index: screwHole.faces[0], kind: 'face' };
}

/** Gives a sentence when there is no screw to put. */
export function planScrews(
  feature: FeatureOf<'screw'>,
  bodies: Body[],
): ScrewsPlan | string {
  const holes = feature.holes.flatMap((ref) => resolveHole(ref, bodies) ?? []);

  if (holes.length < feature.holes.length) {
    return 'A hole it uses no longer exists. Edit it to pick the holes again.';
  }
  const shownBodies = bodies.filter(
    ({ id }) =>
      !feature.ignoredIds.includes(id) ||
      holes.some(({ bodyId }) => bodyId === id),
  );
  const screws: PlannedScrew[] = [];
  let error = 'Click a round hole.';
  let settings: Omit<ScrewsPlan, 'hasOtherHoles' | 'screws'> | undefined;
  /** What the user cannot guess, as this hole was clicked. */
  let warning: string | undefined;

  for (const pickedHole of holes) {
    /** From the same side for all the holes that are like it. */
    let sides = [0, 1];

    for (const item of [
      pickedHole,
      ...(feature.isAll ? getSameHoles(pickedHole, bodies) : []),
    ]) {
      const { bodyId, hole } = item;

      if (findScrew(screws, item)) {
        continue;
      }
      const views = getHoleViews(bodyId, hole, shownBodies);
      const thread = settings?.thread ?? feature.thread;
      const placements = getPlacements(
        sides.map((side) => views[side]),
        feature,
        thread,
      );
      const placement =
        (feature.isFlipped ? placements.at(1) : undefined) ?? placements.at(0);

      if (!placement) {
        error = getError(views, hole, thread);
        warning = item === pickedHole ? error : warning;
        continue;
      }
      const { fit, plan, view } = placement;

      sides = [views.indexOf(view)];
      settings ??= {
        ...plan,
        canHaveInsert: fit.canHaveInsert,
        hasOtherSide: placements.length > 1,
        proposedThread: (thread
          ? getPlacements(views, feature)
          : placements
        ).at(0)?.thread,
        thread: placement.thread,
        threads: THREADS.filter(
          (other) =>
            other === placement.thread ||
            (fitThread(view, other)?.cost ?? Infinity) < MAX_CHOICE_COST,
        ),
      };
      screws.push({
        frame: view.frame,
        parts: plan.parts,
        walls: fit.walls,
      });
    }
  }
  if (!settings) {
    return error;
  }
  return {
    ...settings,
    hasOtherHoles: holes.some((item) =>
      getSameHoles(item, bodies).some(
        ({ hole }) => !holes.some((other) => other.hole === hole),
      ),
    ),
    screws,
    warning: settings.warning ?? warning,
  };
}

/** Puts a screw in one more hole, or takes it away. A hole of another size starts over. */
export function toggleScrewHole(
  feature: FeatureOf<'screw'>,
  item: Selection,
  bodies: Body[],
  hiddenIds: string[],
  screws: PlannedScrew[] = [],
): FeatureOf<'screw'> | undefined {
  const face = findScrewHole(item, bodies);
  const ref = face && createSeatRef(face, bodies);

  if (!ref) {
    return;
  }
  const picked = resolveHole(ref, bodies)!;
  const pickedHoles = feature.holes.flatMap(
    (other) => resolveHole(other, bodies) ?? [],
  );
  const holes = feature.isAll
    ? pickedHoles.flatMap((other) => [other, ...getSameHoles(other, bodies)])
    : pickedHoles;
  // The same screw goes through the holes of several bodies
  const screw = findScrew(screws, picked);
  const others = holes.filter((other) =>
    screw
      ? findScrew([screw], other) === undefined
      : other.hole !== picked.hole,
  );

  if (others.length < holes.length) {
    return {
      ...feature,
      holes: others.map(({ bodyId, hole }) =>
        createSeatRef({ bodyId, index: hole.faces[0], kind: 'face' }, bodies)!,
      ),
      isAll: false,
    };
  }
  const isSameSize =
    holes.length > 0 &&
    Math.abs(holes[0].hole.radius - picked.hole.radius) < TOLERANCE;

  return isSameSize
    ? { ...feature, holes: [...feature.holes, ref] }
    : {
        ...feature,
        hasInsert: undefined,
        hasNut: undefined,
        holes: [ref],
        ignoredIds: hiddenIds.filter((id) =>
          bodies.some((body) => body.id === id),
        ),
        isAll: true,
        isFlipped: false,
        length: undefined,
        thread: undefined,
      };
}

/** Nothing is behind the middle of a hole that goes through. */
function findOpening(
  { direction, length, origin }: PointerRay,
  bodies: Body[],
): BodyHole | undefined {
  return bodies
    .flatMap((body) =>
      findHoles(body).flatMap((hole) => {
        const ends = [
          ...(hole.isStartOpen ? [0] : []),
          ...(hole.isEndOpen ? [hole.length] : []),
        ];
        return ends.flatMap((height) => {
          const center = add(hole.origin, hole.direction, height);
          const distance =
            dot(subtract(center, origin), hole.direction) /
            dot(direction, hole.direction);
          const gap = subtract(add(origin, direction, distance), center);

          return distance < length && Math.hypot(...gap) < hole.radius
            ? [{ bodyId: body.id, distance, hole }]
            : [];
        });
      }),
    )
    .sort((a, b) => a.distance - b.distance)
    .at(0);
}

function findPickedHole(
  item: Selection | { kind: 'plane' | 'point' } | undefined,
  bodies: Body[],
): BodyHole | undefined {
  if (item?.kind !== 'edge' && item?.kind !== 'face') {
    return;
  }
  const { bodyId, index, kind } = item;
  const body = bodies.find(({ id }) => id === bodyId);

  if (!body) {
    return;
  }
  const edges = kind === 'edge' ? [index] : body.faces[index].edges;
  const hole = getNarrowest(
    findHoles(body).filter(
      (other) =>
        (kind === 'face' && other.faces.includes(index)) ||
        isAround(body, edges, other),
    ),
  );

  return hole && { bodyId, hole };
}

function findScrew(
  screws: PlannedScrew[],
  { bodyId, hole }: BodyHole,
): PlannedScrew | undefined {
  return screws.find(({ walls }) =>
    walls.some(
      (wall) => wall.bodyId === bodyId && wall.hole.faces[0] === hole.faces[0],
    ),
  );
}

function getError(
  views: HoleView[],
  { radius }: RoundHole,
  thread: ThreadSize | undefined,
): string {
  const [{ picked, triangles }] = views;
  const isFilled = findObstacles(triangles, { width: radius }).some(
    ([start, end]) => start < picked.end - 0.1 && end > picked.start + 0.1,
  );
  if (isFilled) {
    return 'Something is already in this hole.';
  }
  if (views.some((view) => getFits(view, thread).length > 0)) {
    return 'There is no room for the head of a screw at the end of this hole.';
  }
  const size = formatMeasure(2 * radius);

  return thread
    ? `An ${thread} screw does not go in this hole of ${size}.`
    : `No screw from ${THREADS[0]} to ${THREADS.at(-1)} goes in this hole of ${size}.`;
}

/** The ones that the hole may be made for, unless the user has chosen the thread. */
function getFits(
  view: HoleView,
  thread?: ThreadSize,
): { fit: ThreadFit; thread: ThreadSize }[] {
  return (thread ? [thread] : THREADS).flatMap((item) => {
    const fit = fitThread(view, item);
    return fit && (thread || fit.cost <= MAX_COST)
      ? [{ fit, thread: item }]
      : [];
  });
}

function getNarrowest(holes: RoundHole[]): RoundHole | undefined {
  return holes.reduce<RoundHole | undefined>(
    (best, hole) => (best && best.radius <= hole.radius ? best : hole),
    undefined,
  );
}

/** The ways to put the screw, the most likely one first: its head can be on both sides of some holes. */
function getPlacements(
  views: HoleView[],
  feature: FeatureOf<'screw'>,
  thread?: ThreadSize,
): Placement[] {
  const placements = views
    .flatMap((view) =>
      getFits(view, thread).map((item) => ({
        ...item,
        plan: placeParts(view, item.fit, item.thread, feature),
        view,
      })),
    )
    .filter(({ plan }) => plan.hasRoom)
    .sort((a, b) => a.fit.cost - b.fit.cost);
  const best = placements.at(0);
  const getRank = ({ fit, plan, view }: Placement) =>
    fit.cost -
    (plan.isMadeFor ? 0.2 : 0) -
    // Rather from above, or from the open end
    (view.frame.direction[2] < -0.1 || view === views[0] ? 0.05 : 0);

  return placements
    .filter(
      ({ fit, thread: other }) =>
        other === best!.thread &&
        // A thread chosen by the user may only go from one side
        fit.cost <= Math.max(MAX_COST, best!.fit.cost),
    )
    .sort((a, b) => getRank(a) - getRank(b));
}

/** The other holes of the body that a same screw goes in. */
function getSameHoles({ bodyId, hole }: BodyHole, bodies: Body[]): BodyHole[] {
  const holes = findHoles(bodies.find(({ id }) => id === bodyId)!);
  /** What is around its axis too, like the place for a head. */
  const getProfile = (item: RoundHole) =>
    holes
      .flatMap((other) => {
        const range = getHoleRange(other, item);
        return range ? [[...range, other.radius]] : [];
      })
      .sort((a, b) => a[2] - b[2] || a[0] - b[0])
      .flat();
  const profile = getProfile(hole);

  return holes
    .filter((other) => {
      const otherProfile = getProfile(other);

      return (
        other !== hole &&
        other.isThreaded === hole.isThreaded &&
        dot(other.direction, hole.direction) > 1 - TOLERANCE &&
        otherProfile.length === profile.length &&
        otherProfile.every(
          (value, index) => Math.abs(value - profile[index]) < TOLERANCE,
        )
      );
    })
    .map((other) => ({ bodyId, hole: other }));
}

/** Whether edges are round ones around a hole, not much larger than it. */
function isAround(
  { edges, lines }: Body,
  indices: number[],
  { direction, origin, radius }: RoundHole,
): boolean {
  return (
    indices.length > 0 &&
    indices.every((index) => {
      const { count, start } = edges[index];
      const places = Array.from({ length: count }, (_, position) => {
        const point = 3 * (start + position);
        const gap = subtract(
          [lines[point], lines[point + 1], lines[point + 2]],
          origin,
        );
        const height = dot(gap, direction);

        return [height, Math.hypot(...add(gap, direction, -height))];
      });

      return (
        count > 2 &&
        places.every(
          ([height, distance]) =>
            distance < 3 * radius &&
            Math.abs(height - places[0][0]) < TOLERANCE &&
            Math.abs(distance - places[0][1]) < TOLERANCE,
        )
      );
    })
  );
}

/** The hole that a face is a part of, or the one that is now on the same axis. */
function resolveHole(ref: SeatRef, bodies: Body[]): BodyHole | undefined {
  const { bodyId, center } = ref;
  const body = bodies.find(({ id }) => id === bodyId);

  if (!body) {
    return;
  }
  const holes = findHoles(body);
  const index = resolveSeat(ref, body);
  const getDistance = ({ direction, origin }: RoundHole) =>
    Math.hypot(...cross(subtract(center, origin), direction));
  const hole =
    holes.find(({ faces }) => faces.includes(index)) ??
    getNarrowest(holes.filter((other) => getDistance(other) < TOLERANCE));

  return hole && { bodyId, hole };
}
