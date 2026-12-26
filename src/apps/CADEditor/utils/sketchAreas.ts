import {
  type Point2,
  type SketchContent,
  type SketchShape,
} from '../types/Feature';
import { findCrossings } from './pathCrossings';
import {
  cutPath,
  getBounds,
  getBulge,
  getClosestPoint,
  getPathDirection,
  getPathLength,
  getPathPoint,
  getPathRatio,
  isArc,
  type Path,
} from './paths';
import { createPointNumbers } from './pointNumbers';
import {
  type ClosedShape,
  getSketchCurves,
  type SketchCurve,
} from './sketchCurves';
import { GAP_MAX, getDistance } from './sketchEntities';
import {
  containsPoint,
  createClosedShape,
  getArea,
  reverseSide,
  toSide,
} from './sketchSides';
import { getUncutShapes } from './uncutShapes';

/** Sides from which a point inside of an area is looked for. */
const INNER_TRIES = 3;
/** Two parts of a curve closer than this follow each other. */
const LINK_MAX = 1e-9;

/** Around some areas as a whole, and around their holes. */
export type Outlines = {
  /** Whether some of them have a point in common. */
  areTouching: boolean;
  shapes: SketchShape[];
};

export type SketchAreas = {
  areas: Area[];
  getOutlines: (filled: boolean[]) => Outlines;
  /** The shapes the areas are cut out of. */
  uncutShapes: ClosedShape[];
};

type Area = {
  /** Point that is in none of the areas it contains. */
  innerPoint: Point2;
  /** The same one as long as the area has the same sides, whatever their sizes. */
  key: string;
  /** Without its holes. */
  shape: SketchShape;
};

/** Longest side made of the edges of a same line, arc or curve. */
type Chain = {
  /** Curves its first edge is a part of. */
  first: CurvePart[];
  last: CurvePart[];
  /** Curves it is a part of as a whole. */
  parts: CurvePart[];
  path: Path;
  start: number;
};

/** The first ratio is the highest one when the curve is reversed. */
type CurvePart = { curve: number; from: number; to: number };

/** Part of a curve between two crossings, in one direction. */
type Edge = {
  end: number;
  /** Curves it is a part of, several ones when they are on each other. */
  parts: CurvePart[];
  path: Path;
  /** Number of its first point. */
  start: number;
  /** The same one in the other direction. */
  twin: Edge;
};

/** Around an area, which is on the left of its edges. */
type Loop = {
  /** Sides in both orders, then where the first one starts. */
  key: number[][];
  shape: SketchShape;
  /** Position of the drawn shape that it goes around, or -1. */
  uncutIndex: number;
};

/** Point of a curve where it is cut. */
type Stop = { number: number; ratio: number };

/** Cuts the shapes of a sketch where they cross or touch each other, to get every area they surround. */
export function createSketchAreas(sketch: SketchContent): SketchAreas {
  const { curves } = getSketchCurves(sketch);
  const uncutShapes = getUncutShapes(sketch);
  const { edges: allEdges, points } = cutCurves(curves);
  let edges = removeOpenEdges(allEdges);
  let walks = findWalks(edges, createTurn(edges));
  const walkOf = new Map(
    walks.flatMap((walk) => walk.map((edge) => [edge, walk] as const)),
  );
  const closedEdges = edges.filter(
    (edge) => walkOf.get(edge) !== walkOf.get(edge.twin),
  );

  // An edge with the same area on both sides only links two shapes
  if (closedEdges.length < edges.length) {
    edges = closedEdges;
    walks = findWalks(edges, createTurn(edges));
  }
  const turn = createTurn(edges);
  const groups = getGroups(edges);
  const stars = Map.groupBy(edges, ({ start }) => start);
  const createLoop = (loop: Edge[]) =>
    describeLoop(loop, {
      curves,
      isCrossing: (point) => stars.get(point)!.length > 2,
      points,
      uncutShapes,
    });
  const areas = walks.flatMap((walk) => {
    const loops = splitWalk(walk);
    const outline = loops.find((loop) => getSignedArea(loop, points) > 0);
    return outline
      ? [
          {
            edges: [...walk],
            group: groups.get(walk[0].start),
            loop: createLoop(outline),
            walk,
          },
        ]
      : [];
  });
  const isUncut =
    areas.length === uncutShapes.length &&
    areas.every(({ loop }) => loop.uncutIndex >= 0);

  areas.sort((a, b) => compareLoops(a.loop, b.loop, isUncut));
  const sizes = areas.map(({ loop }) => getArea(loop.shape));
  const areaOf = new Map<Edge, number>();

  for (const walk of walks) {
    let position = areas.findIndex((area) => area.walk === walk);

    if (position < 0) {
      // Around several areas, which are together a hole of the one they are in
      const { start } = walk[0];
      const containers = areas.flatMap(({ group, loop }, index) =>
        group !== groups.get(start) && containsPoint(loop.shape, points[start])
          ? [index]
          : [],
      );
      position = containers.toSorted((a, b) => sizes[a] - sizes[b]).at(0) ?? -1;

      if (position >= 0) {
        areas[position].edges.push(...walk);
      }
    }
    walk.forEach((edge) => areaOf.set(edge, position));
  }

  // Several areas may have the same sides, always in the same order
  const names = areas.map(({ loop }) => loop.key[1].join());

  return {
    areas: areas.map(({ edges: sides, loop, walk }, index) => ({
      innerPoint: findInnerPoint(walk, sides),
      key: `${names[index]}/${names.slice(0, index).filter((name) => name === names[index]).length}`,
      shape: loop.shape,
    })),
    getOutlines: (filled) => {
      const isFilled = (edge: Edge) => filled[areaOf.get(edge)!] ?? false;
      const isSide = (edge: Edge) => isFilled(edge) && !isFilled(edge.twin);
      const sides = edges.filter(isSide);
      const loops = findWalks(sides, (edge) => turn(edge, isSide))
        .flatMap(splitWalk)
        .map(createLoop);
      const areUncut = loops.every(({ uncutIndex }) => uncutIndex >= 0);

      loops.sort((a, b) => compareLoops(a, b, areUncut));
      return {
        areTouching:
          new Set(sides.map(({ start }) => start)).size < sides.length,
        shapes: loops.map(({ shape }) => shape),
      };
    },
    uncutShapes,
  };
}

function compareLoops(a: Loop, b: Loop, areUncut: boolean): number {
  if (areUncut) {
    return a.uncutIndex - b.uncutIndex;
  }
  for (const [index, numbers] of a.key.entries()) {
    const others = b.key[index];
    const position = numbers.findIndex(
      (value, valueIndex) => value !== others.at(valueIndex),
    );
    if (position >= 0) {
      return numbers[position] - (others.at(position) ?? -1);
    }
    if (numbers.length < others.length) {
      return -1;
    }
  }
  return 0;
}

function createLoopShape(
  chains: Chain[],
  curves: SketchCurve[],
  points: Point2[],
): SketchShape {
  const [{ path }] = chains;

  if (chains.length === 1 && isArc(path)) {
    const { center, radius } = path;

    return { diameter: 2 * radius, type: 'circle', x: center[0], y: center[1] };
  }
  return createClosedShape(
    chains.map(({ parts, path: chainPath, start }, index) => {
      const part = parts.find(isWhole);
      const side = part && curves[part.curve].side;

      if (side) {
        return part.from < part.to ? side : reverseSide(side);
      }
      return {
        ...toSide(chainPath),
        points: [
          points[start],
          points[chains[(index + 1) % chains.length].start],
        ],
      };
    }),
  );
}

/** Gives the next edge around the area on the left of an edge, among the accepted ones. */
function createTurn(
  edges: Edge[],
): (edge: Edge, isAccepted?: (edge: Edge) => boolean) => Edge {
  const stars = Map.groupBy(edges, ({ start }) => start);

  stars.forEach((star) => {
    if (star.length < 3) {
      return;
    }
    // On a circle small enough for each edge to cross it only once
    const radius =
      Math.min(
        ...star.map(({ path }) =>
          Math.min(
            getDistance(getPathPoint(path, 0), getPathPoint(path, 1)),
            isArc(path) ? path.radius : Infinity,
          ),
        ),
      ) / 4;
    const angles = new Map(
      star.map((edge) => [edge, getAngle(edge.path, radius)]),
    );
    star.sort((a, b) => angles.get(a)! - angles.get(b)!);
  });

  return (edge, isAccepted = () => true) => {
    const star = stars.get(edge.end)!;
    const position = star.indexOf(edge.twin);
    const step = star.findIndex((_, index) =>
      isAccepted(star.at(position - index - 1)!),
    );
    return star.at(position - step - 1)!;
  };
}

/** Cuts the curves at every point they have in common. */
function cutCurves(curves: SketchCurve[]): { edges: Edge[]; points: Point2[] } {
  const { getNumber, points } = createPointNumbers();
  const bounds = curves.map(({ path }) => getBounds(path));
  const stops = curves.map(({ side }) =>
    (side?.points ?? []).map((point, ratio) => ({
      number: getNumber(point),
      ratio,
    })),
  );
  // A circle has no ends, but its edges need some
  curves.forEach(({ path, side }, index) => {
    if (!side) {
      stops[index] = [0, 0.5].map((ratio) => ({
        number: getNumber(getPathPoint(path, ratio)),
        ratio,
      }));
    }
  });
  const ends = stops.map((stop) => [...stop]);
  const order = curves
    .map((_, index) => index)
    .sort((a, b) => bounds[a][0] - bounds[b][0]);

  order.forEach((curve, position) => {
    for (const other of order.slice(position + 1)) {
      if (bounds[other][0] > bounds[curve][2] + GAP_MAX) {
        break;
      }
      if (
        bounds[other][1] > bounds[curve][3] + GAP_MAX ||
        bounds[other][3] < bounds[curve][1] - GAP_MAX
      ) {
        continue;
      }
      const { path } = curves[curve];

      findCrossings(path, curves[other].path).forEach(([ratio, otherRatio]) => {
        const number = getNumber(getPathPoint(path, ratio));
        stops[curve].push({ number, ratio });
        stops[other].push({ number, ratio: otherRatio });
      });
      for (const [from, to] of [
        [curve, other],
        [other, curve],
      ]) {
        ends[from].forEach(({ number }) => {
          const point = points[number];
          const ratio = Math.min(
            Math.max(getPathRatio(curves[to].path, point), 0),
            1,
          );
          if (
            getDistance(getPathPoint(curves[to].path, ratio), point) < GAP_MAX
          ) {
            stops[to].push({ number, ratio });
          }
        });
      }
    }
  });

  const edges: Edge[] = [];
  const edgesByEnds = new Map<string, Edge[]>();

  function addEdge(part: CurvePart, start: number, end: number): void {
    const path = cutPath(curves[part.curve].path, part.from, part.to);

    if (start === end) {
      if (getPathLength(path) > 4 * GAP_MAX) {
        // Comes back to its first point
        const middle = (part.from + part.to) / 2;
        const number = getNumber(getPathPoint(path, 0.5));
        addEdge({ ...part, to: middle }, start, number);
        addEdge({ ...part, from: middle }, number, end);
      }
      return;
    }
    const key = [start, end].sort((a, b) => a - b).join();
    const others = edgesByEnds.get(key) ?? [];
    const point = getPathPoint(path, 0.5);
    const same = others.find(
      (other) =>
        getDistance(getClosestPoint(other.path, point), point) < GAP_MAX,
    );

    if (same) {
      const [edge, twin] =
        same.start === start ? [same, same.twin] : [same.twin, same];
      edge.parts.push(part);
      twin.parts.push(reversePart(part));
      return;
    }
    const edge = { end, parts: [part], path, start } as Edge;
    edge.twin = {
      end: start,
      parts: [reversePart(part)],
      path: cutPath(path, 1, 0),
      start: end,
      twin: edge,
    };
    edges.push(edge, edge.twin);
    edgesByEnds.set(key, [...others, edge]);
  }

  curves.forEach(({ path, side }, curve) => {
    const margin = (4 * GAP_MAX) / getPathLength(path);
    const kept: Stop[] = [];

    for (const stop of stops[curve].sort((a, b) => a.ratio - b.ratio)) {
      const last = kept.at(-1);

      if (last?.number !== stop.number || stop.ratio - last.ratio > margin) {
        kept.push(stop);
      } else if (side && stop.ratio === 1) {
        kept[kept.length - 1] = stop;
      }
    }
    if (!side) {
      const [first] = kept;
      const last = kept.at(-1)!;
      const next = { ...first, ratio: first.ratio + 1 };

      if (last.number === next.number && next.ratio - last.ratio < margin) {
        kept.pop();
      }
      kept.push(next);
    }
    kept
      .slice(1)
      .forEach(({ number, ratio }, index) =>
        addEdge(
          { curve, from: kept[index].ratio, to: ratio },
          kept[index].number,
          number,
        ),
      );
  });

  return { edges, points };
}

/** Joins the edges of a loop into its sides, and names them. */
function describeLoop(
  loop: Edge[],
  {
    curves,
    isCrossing,
    points,
    uncutShapes,
  }: {
    curves: SketchCurve[];
    /** Whether other edges end on a point of the loop. */
    isCrossing: (point: number) => boolean;
    points: Point2[];
    uncutShapes: ClosedShape[];
  },
): Loop {
  const chains = reduceChains(
    loop.map(({ parts, path, start }) => ({
      first: parts,
      last: parts,
      parts,
      path,
      start,
    })),
    (chain, next) => joinChains(chain, next, curves),
  );
  const names = chains.map(({ first, parts }) => {
    const [{ curve, from, to }] = (parts.length > 0 ? parts : first).toSorted(
      (a, b) => a.curve - b.curve,
    );
    return 2 * curve + (from < to ? 0 : 1);
  });
  /** Always starts on the same side. */
  const start = names
    .map((_, index) => index)
    .reduce((best, index) =>
      isBefore(rotate(names, index), rotate(names, best)) ? index : best,
    );
  const uncutIndex = uncutShapes.findIndex(
    (uncutShape) =>
      uncutShape.curves.length === chains.length &&
      chains.every(({ parts }) =>
        parts.some(
          (part) => isWhole(part) && uncutShape.curves.includes(part.curve),
        ),
      ),
  );

  return {
    key: [
      names.toSorted((a, b) => a - b),
      rotate(names, start),
      [Math.min(chains[start].first[0].from, chains[start].first[0].to)],
    ],
    shape:
      uncutShapes[uncutIndex]?.shape ??
      createLoopShape(
        // The lines that another shape separated are a single one without it
        reduceChains(rotate(chains, start), (chain, next) => {
          const path =
            isCrossing(next.start) && joinPaths(chain.path, next.path);

          return path ? { ...chain, parts: [], path } : undefined;
        }),
        curves,
        points,
      ),
    uncutIndex,
  };
}

/** The middle of what is on the left of a side, up to the opposite one. */
function findInnerPoint(outline: Edge[], sides: Edge[]): Point2 {
  const length = Math.hypot(
    ...[0, 1].map((axis) => {
      const bounds = outline.map(({ path }) => getBounds(path));
      return (
        Math.max(...bounds.map((bound) => bound[axis + 2])) -
        Math.min(...bounds.map((bound) => bound[axis]))
      );
    }),
  );
  const [{ point }] = outline
    .toSorted((a, b) => getPathLength(b.path) - getPathLength(a.path))
    .slice(0, INNER_TRIES)
    .map(({ path }) => {
      const start = getPathPoint(path, 0.5);
      const [dx, dy] = getPathDirection(path, 0.5);
      const scale = (2 * length) / Math.hypot(dx, dy);
      const ray: Path = [start, [start[0] - scale * dy, start[1] + scale * dx]];
      const ratio = Math.min(
        1,
        ...sides
          .flatMap((side) => findCrossings(ray, side.path))
          .map(([crossing]) => crossing)
          .filter((crossing) => crossing * 2 * length > GAP_MAX),
      );
      return { point: getPathPoint(ray, ratio / 2), ratio };
    })
    .sort((a, b) => b.ratio - a.ratio);

  return point;
}

/** Follows the edges until they come back to the first one. */
function findWalks(edges: Edge[], turn: (edge: Edge) => Edge): Edge[][] {
  const seen = new Set<Edge>();

  return edges.flatMap((edge) => {
    const walk: Edge[] = [];

    for (let next = edge; !seen.has(next); next = turn(next)) {
      seen.add(next);
      walk.push(next);
    }
    return walk.length > 0 ? [walk] : [];
  });
}

/** Direction of the point where a path leaves a circle around its start. */
function getAngle(path: Path, radius: number): number {
  const start = getPathPoint(path, 0);
  let ratio: number;

  if (isArc(path)) {
    ratio = (2 * Math.asin(radius / (2 * path.radius))) / Math.abs(path.sweep);
  } else if (path.length === 2) {
    ratio = 1;
  } else {
    let step = 1 / 16;
    ratio = 0;

    for (let count = 0; count < 100 && step > LINK_MAX; count++) {
      if (getDistance(getPathPoint(path, ratio + step), start) < radius) {
        ratio += step;
      } else {
        step /= 2;
      }
    }
  }
  const [x, y] = getPathPoint(path, ratio);

  return Math.atan2(y - start[1], x - start[0]);
}

/** Gives the same number to the points that edges link. */
function getGroups(edges: Edge[]): Map<number, number> {
  const groups = new Map<number, number>();
  const stars = Map.groupBy(edges, ({ start }) => start);

  for (const point of stars.keys()) {
    const pending = groups.has(point) ? [] : [point];

    while (pending.length > 0) {
      const next = pending.pop()!;

      if (!groups.has(next)) {
        groups.set(next, point);
        pending.push(...stars.get(next)!.map(({ end }) => end));
      }
    }
  }
  return groups;
}

/** Positive when it goes counterclockwise. */
function getSignedArea(loop: Edge[], points: Point2[]): number {
  const origin = points[loop[0].start];

  return loop.reduce((sum, { end, path, start }) => {
    const [[ax, ay], [bx, by]] = [points[start], points[end]].map((point) => [
      point[0] - origin[0],
      point[1] - origin[1],
    ]);
    return sum + (ax * by - ay * bx) / 2 + getBulge(path);
  }, 0);
}

function isBefore(numbers: number[], others: number[]): boolean {
  const index = numbers.findIndex(
    (value, position) => value !== others[position],
  );
  return index >= 0 && numbers[index] < others[index];
}

function isWhole({ from, to }: CurvePart): boolean {
  return Math.abs(to - from) > 1 - LINK_MAX;
}

/** Undefined when they are not parts of the same line, arc or curve. */
function joinChains(
  chain: Chain,
  next: Chain,
  curves: SketchCurve[],
): Chain | undefined {
  const isLinked = (part: CurvePart, other: CurvePart) => {
    const gap = Math.abs(part.to - other.from);

    return (
      part.curve === other.curve &&
      part.from < part.to === other.from < other.to &&
      (gap < LINK_MAX ||
        // Goes on after the first point of a circle
        (!curves[part.curve].side && Math.abs(gap - 1) < LINK_MAX))
    );
  };

  if (!chain.last.some((part) => next.first.some((o) => isLinked(part, o)))) {
    return;
  }
  const parts = chain.parts.flatMap((part) => {
    const other = next.parts.find((candidate) => isLinked(part, candidate));

    return other ? [{ ...part, to: part.to + other.to - other.from }] : [];
  });
  const path =
    parts.length > 0
      ? cutPath(curves[parts[0].curve].path, parts[0].from, parts[0].to)
      : joinPaths(chain.path, next.path);

  return path && { ...chain, last: next.last, parts, path };
}

/** Undefined when they are not on the same line or circle. */
function joinPaths(path: Path, next: Path): Path | undefined {
  if (isArc(path) && isArc(next)) {
    return getDistance(path.center, next.center) < GAP_MAX &&
      Math.abs(path.radius - next.radius) < GAP_MAX
      ? { ...path, sweep: path.sweep + next.sweep }
      : undefined;
  }
  if (!isArc(path) && !isArc(next) && path.length + next.length === 4) {
    const joined = [path[0], next[1]];

    return getDistance(getClosestPoint(joined, path[1]), path[1]) < GAP_MAX
      ? joined
      : undefined;
  }
}

/** Joins the chains that follow each other, up to the first one, when they can be. */
function reduceChains(
  chains: Chain[],
  join: (chain: Chain, next: Chain) => Chain | undefined,
): Chain[] {
  const result = chains.reduce<Chain[]>((kept, chain) => {
    const joined = kept.length > 0 && join(kept.at(-1)!, chain);

    return joined ? kept.with(-1, joined) : [...kept, chain];
  }, []);
  const joined =
    result.length > 1 ? join(result.at(-1)!, result[0]) : undefined;

  return joined ? [joined, ...result.slice(1, -1)] : result;
}

/** Leaves the edges that have another one at each end. */
function removeOpenEdges(edges: Edge[]): Edge[] {
  const counts = new Map<number, number>();

  edges.forEach(({ start }) => counts.set(start, (counts.get(start) ?? 0) + 1));
  const kept = edges.filter(
    ({ end, start }) => counts.get(start)! > 1 && counts.get(end)! > 1,
  );
  return kept.length < edges.length ? removeOpenEdges(kept) : kept;
}

function reversePart({ curve, from, to }: CurvePart): CurvePart {
  return { curve, from: to, to: from };
}

function rotate<Item>(items: Item[], start: number): Item[] {
  return [...items.slice(start), ...items.slice(0, start)];
}

/** Separates the loops that only have a point in common. */
function splitWalk(walk: Edge[]): Edge[][] {
  const loops: Edge[][] = [];
  const path: Edge[] = [];

  walk.forEach((edge) => {
    const index = path.findIndex(({ start }) => start === edge.start);

    if (index >= 0) {
      loops.push(path.splice(index));
    }
    path.push(edge);
  });

  return [...loops, path];
}
