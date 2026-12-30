import { type ThreadSize } from '../../types/Feature';
import { type Body } from '../../types/Model';
import { FASTENERS, getScrewPitch } from '../fasteners';
import { add, getPlaneAxes } from '../plane';
import { findHoles, getHoleRange, type RoundHole } from './findHoles';
import {
  findObstacles,
  type Frame,
  getBodiesAround,
  getTrianglesAround,
  reverseFrame,
  reverseTriangle,
  type Triangle,
} from './obstacles';

/** What is on the axis of a hole, from one of its ends. */
export type HoleView = {
  /** Its direction goes from the head to the end of the screw. */
  frame: Frame;
  picked: Wall;
  triangles: Triangle[];
  walls: Wall[];
};

/** How a screw would go in a hole. */
export type ThreadFit = {
  /** What the hole can receive. */
  canHaveInsert: boolean;
  /** The lower, the more likely. */
  cost: number;
  /** What holds the end of the screw when there is no nut. */
  grip: 'insert' | 'none' | 'thread';
  /** Nothing is in the way of the screw until there, on the side of its end. */
  high: number;
  /** The same on the side of its head. */
  low: number;
  /** The holes it goes through, from its head to its end. */
  walls: Wall[];
};

/** A round hole on the axis of a screw. */
export type Wall = {
  bodyId: string;
  /** Where it ends along the axis. */
  end: number;
  hole: RoundHole;
  start: number;
};

/** Ratio to the radius of a hole of half of the widest part around it, with what is next to it. */
const REACH_RATIO = 5;
/** Ratio to the diameter of the screw of the largest empty space between two holes. */
const GAP_RATIO = 5;
/** A hole can be a little larger than what the standard tells. */
const MAX_LOOSENESS = 0.7;
const TOLERANCE = 0.1;

/** Added to the cost, M3 is the most common one. */
const RARITY: Record<ThreadSize, number> = {
  M2: 0.15,
  'M2.5': 0.15,
  M3: 0,
  M4: 0.05,
  M5: 0.05,
  M6: 0.05,
  M8: 0.05,
};

/** Undefined when the screw is too large for the hole. */
export function fitThread(
  { picked, triangles, walls }: HoleView,
  thread: ThreadSize,
): ThreadFit | undefined {
  const { clearance, diameter } = FASTENERS[thread];
  const pitch = getScrewPitch(thread);
  // What is inside its thread, with what a printer adds in a hole
  const core = 0.9 * (diameter - 1.2 * pitch);
  const maxWidth = Math.max(
    clearance[2] + MAX_LOOSENESS,
    2 * picked.hole.radius,
  );
  const obstacles = findObstacles(triangles, { width: core });

  if (
    2 * picked.hole.radius < core ||
    obstacles.some(
      ([start, end]) =>
        start < picked.end - TOLERANCE && end > picked.start + TOLERANCE,
    )
  ) {
    return;
  }
  const low = Math.max(
    ...obstacles.map(([, end]) =>
      end <= picked.start + TOLERANCE ? end : -Infinity,
    ),
    -Infinity,
  );
  const high = Math.min(
    ...obstacles.map(([start]) =>
      start >= picked.end - TOLERANCE ? start : Infinity,
    ),
    Infinity,
  );
  const maxGap = GAP_RATIO * diameter;
  const isUsable = ({ end, hole, start }: Wall) =>
    2 * hole.radius >= core &&
    2 * hole.radius <= maxWidth &&
    start >= low - TOLERANCE &&
    end <= high + TOLERANCE;
  const chain = [picked];

  for (const wall of walls) {
    if (
      wall.start >= chain.at(-1)!.end - TOLERANCE &&
      wall.start - chain.at(-1)!.end <= maxGap &&
      isUsable(wall)
    ) {
      chain.push(wall);
    }
  }
  for (const wall of walls.toReversed()) {
    if (
      wall.end <= chain[0].start + TOLERANCE &&
      chain[0].start - wall.end <= maxGap &&
      isUsable(wall)
    ) {
      chain.unshift(wall);
    }
  }
  const tip = chain.at(-1)!;
  const isThrough = high > tip.end + TOLERANCE;
  const isAlone = chain.length === 1;
  // This screw is too large to go in the hole of another part, or too small to hold it
  const leavesPart = walls.some(
    ({ bodyId, end, hole, start }) =>
      (2 * hole.radius < core ||
        chain.every((wall) => wall.bodyId !== bodyId)) &&
      start - tip.end <= maxGap &&
      chain[0].start - end <= maxGap,
  );
  const grips = getGrips(tip, thread, isThrough, isAlone).sort(
    (a, b) => a.cost - b.cost,
  );
  const [{ cost, grip }] = grips;

  return {
    canHaveInsert: grips.some((item) => item.grip === 'insert'),
    cost:
      Math.max(
        cost,
        ...chain
          .slice(0, -1)
          .map(
            ({ hole: { isThreaded, radius } }) =>
              getClearanceCost(2 * radius, thread) +
              (isThreaded || 2 * radius < diameter - TOLERANCE ? 0.5 : 0),
          ),
      ) +
      RARITY[thread] +
      (leavesPart ? 0.4 : 0),
    grip,
    high: isThrough ? high : tip.end,
    low,
    walls: chain,
  };
}

/** What is on the axis of a hole, seen from its open end, then from the other one. */
export function getHoleViews(
  bodyId: string,
  hole: RoundHole,
  bodies: Body[],
): HoleView[] {
  const { direction, length, origin, radius } = hole;
  const reach = REACH_RATIO * radius;
  const frame = {
    direction,
    origin: add(origin, direction, length / 2),
    x: getPlaneAxes({ normal: direction }).x,
  };
  const bodiesAround = getBodiesAround(bodies, frame, reach);
  const triangles = getTrianglesAround(bodiesAround, frame, reach);
  const walls = bodiesAround
    .flatMap((body) =>
      findHoles(body).flatMap((other): Wall[] => {
        const range = getHoleRange(other, frame);

        return range
          ? [{ bodyId: body.id, end: range[1], hole: other, start: range[0] }]
          : [];
      }),
    )
    .sort((a, b) => a.start - b.start);
  const otherWalls = walls
    .map((wall) => ({ ...wall, end: -wall.start, start: -wall.end }))
    .sort((a, b) => a.start - b.start);
  const findPicked = (items: Wall[]) =>
    items.find((wall) => wall.bodyId === bodyId && wall.hole === hole)!;

  return [
    { frame, picked: findPicked(walls), triangles, walls },
    {
      frame: reverseFrame(frame),
      picked: findPicked(otherWalls),
      triangles: triangles.map(reverseTriangle),
      walls: otherWalls,
    },
  ];
}

/** How far a hole is from the ones that the standard gives to a screw. */
function getClearanceCost(width: number, thread: ThreadSize): number {
  const {
    clearance: [close, normal, loose],
    diameter,
  } = FASTENERS[thread];

  // As large as the screw: the hole of someone who does not know the standard
  if (width < close - TOLERANCE) {
    return 0.12 + Math.abs(width - diameter);
  }
  return (
    0.25 * Math.abs(Math.min(width, loose) - normal) +
    Math.max(width - loose, 0)
  );
}

function getGrips(
  { end, hole: { isThreaded, radius }, start }: Wall,
  thread: ThreadSize,
  isThrough: boolean,
  isAlone: boolean,
): { cost: number; grip: ThreadFit['grip'] }[] {
  const { diameter, insert } = FASTENERS[thread];
  const width = 2 * radius;
  const depth = end - start;

  if (isThreaded) {
    return [{ cost: Math.abs(width - diameter), grip: 'thread' }];
  }
  return [
    ...(Math.abs(width - insert.diameter) <= TOLERANCE + 1e-6 &&
    depth >= insert.length - TOLERANCE
      ? [
          {
            cost:
              Math.abs(width - insert.diameter) +
              0.02 * Math.min(Math.abs(depth - insert.length - 1), 5) +
              (isThrough ? 0.2 : 0),
            grip: 'insert' as const,
          },
        ]
      : []),
    width < diameter - 1.5 * TOLERANCE
      ? {
          cost:
            1.2 * Math.abs(width - diameter + getScrewPitch(thread)) +
            (isThrough && isAlone ? 0.15 : 0),
          grip: 'thread',
        }
      : {
          cost: getClearanceCost(width, thread) + (isThrough ? 0 : 0.3),
          grip: 'none',
        },
  ];
}
