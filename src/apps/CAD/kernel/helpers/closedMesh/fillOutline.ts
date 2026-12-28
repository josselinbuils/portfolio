import { type Point2, type Point3 } from '../../../types/Feature';
import { add, cross, normalise, worldToPlane } from '../../../utils/plane';
import { type Segment, type Triangle } from './getBoundary';

type Corner = {
  /** Whether cutting it would cover a place that is out of the outline. */
  isBlocked: boolean;
  point: number;
  /** Between the points before and after it. */
  width: number;
};

/**
 * Triangles that end exactly on the segments, even where two sides of a narrow
 * outline cross each other. The narrowest corners are cut first.
 */
export function fillOutline(outline: Segment[], points: Point3[]): Triangle[] {
  const flatPoints = flatten(outline, points);
  const corners = joinLoops(getLoops(outline), flatPoints).map<Corner>(
    (point) => ({ isBlocked: false, point, width: 0 }),
  );
  const triangles: Triangle[] = [];
  let triedCount = 0;

  const getTriangle = (position: number): Triangle => [
    corners.at(position - 1)!.point,
    corners[position].point,
    corners[(position + 1) % corners.length].point,
  ];
  const update = (position: number) => {
    const [before, , after] = getTriangle(position);
    corners[position].isBlocked = false;
    corners[position].width = getGap(flatPoints[before], flatPoints[after]);
  };
  const cut = (position: number) => {
    triangles.push(getTriangle(position));
    corners.splice(position, 1);
    update(position % corners.length);
    update((position || corners.length) - 1);
  };
  corners.forEach((_, position) => {
    update(position);
  });

  while (corners.length > 2) {
    const position = findNarrowest(corners.map(getFreeWidth));

    if (position === -1 && triangles.length > triedCount) {
      corners.forEach((corner) => {
        corner.isBlocked = false;
      });
      triedCount = triangles.length;
    } else if (position === -1) {
      cut(findNarrowest(corners.map(({ width }) => width)));
    } else if (isEar(getTriangle(position), corners, flatPoints)) {
      cut(position);
    } else {
      corners[position].isBlocked = true;
    }
  }
  return triangles.filter((triangle) => new Set(triangle).size === 3);
}

/** Returns -1 when there is none. */
function findNarrowest(widths: number[]): number {
  let best = -1;

  widths.forEach((width, position) => {
    if (width < (widths[best] ?? Infinity)) {
      best = position;
    }
  });
  return best;
}

/** A point that has several bridges comes several times, with other sides. */
function findSide(
  loop: number[],
  start: number,
  end: number,
  points: Point2[],
): number {
  const position = loop.findIndex((point, index) => {
    const before = points[loop.at(index - 1)!];
    const after = points[loop[(index + 1) % loop.length]];
    const isLeftOfFirst = getTurn(before, points[point], points[end]) >= 0;
    const isLeftOfSecond = getTurn(points[point], after, points[end]) >= 0;

    return (
      point === start &&
      (getTurn(before, points[point], after) >= 0
        ? isLeftOfFirst && isLeftOfSecond
        : isLeftOfFirst || isLeftOfSecond)
    );
  });
  return position === -1 ? loop.indexOf(start) : position;
}

/** Seen from the side where the outline turns counterclockwise. */
function flatten(outline: Segment[], points: Point3[]): Point2[] {
  const direction = outline.reduce<Point3>(
    (sum, [from, to]) => add(sum, cross(points[from], points[to])),
    [0, 0, 0],
  );
  const normal: Point3 =
    Math.hypot(...direction) > 0 ? normalise(direction) : [0, 0, 1];
  const flatPoints: Point2[] = [];

  for (const [from] of outline) {
    flatPoints[from] = worldToPlane(
      { normal, origin: [0, 0, 0] },
      points[from],
    );
  }
  return flatPoints;
}

function getFreeWidth({ isBlocked, width }: Corner): number {
  return isBlocked ? Infinity : width;
}

/** Square of the distance. */
function getGap(a: Point2, b: Point2): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

function getLoops(outline: Segment[]): number[][] {
  const nextPoints = new Map<number, number[]>();
  const loops: number[][] = [];

  for (const [from, to] of outline) {
    nextPoints.set(from, [...(nextPoints.get(from) ?? []), to]);
  }
  for (const [start] of outline) {
    const loop: number[] = [];
    let point = nextPoints.get(start)?.pop();

    while (point !== undefined) {
      loop.push(point);
      point = nextPoints.get(point)?.pop();
    }
    if (loop.length > 0) {
      loops.push(loop);
    }
  }
  return loops;
}

/** Positive when it turns counterclockwise. */
function getTurn(a: Point2, b: Point2, c: Point2): number {
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
}

/** Whether the triangle is in the outline, away from its other sides. */
function isEar(
  triangle: Triangle,
  corners: Corner[],
  points: Point2[],
): boolean {
  const [a, b, c] = triangle.map((point) => points[point]);

  return (
    getTurn(a, b, c) > 0 &&
    !corners.some(({ point }, index) => {
      const from = points[corners.at(index - 1)!.point];
      const to = points[point];
      const isInside =
        getTurn(a, b, to) >= 0 &&
        getTurn(b, c, to) >= 0 &&
        getTurn(c, a, to) >= 0 &&
        !triangle.includes(point);

      return (
        isInside ||
        (getTurn(a, c, from) * getTurn(a, c, to) < 0 &&
          getTurn(from, to, a) * getTurn(from, to, c) < 0)
      );
    })
  );
}

/** Goes from the closest loop to the next one and back, until there is only one. */
function joinLoops(
  [firstLoop = [], ...otherLoops]: number[][],
  points: Point2[],
): number[] {
  const findBridge = (from: number[], loop: number[]) => {
    let bridge = { end: 0, gap: Infinity, loop, start: 0 };

    for (const start of from) {
      loop.forEach((point, end) => {
        const gap = getGap(points[start], points[point]);

        if (gap < bridge.gap) {
          bridge = { end, gap, loop, start };
        }
      });
    }
    return bridge;
  };
  let bridges = otherLoops.map((loop) => findBridge(firstLoop, loop));
  let result = firstLoop;

  while (bridges.length > 0) {
    const closest = bridges.reduce((a, b) => (b.gap < a.gap ? b : a));
    const { end, loop, start } = closest;
    const position = findSide(result, start, loop[end], points);

    result = [
      ...result.slice(0, position + 1),
      ...loop.slice(end),
      ...loop.slice(0, end + 1),
      ...result.slice(position),
    ];
    bridges = bridges
      .filter((bridge) => bridge !== closest)
      .map((bridge) => {
        const newBridge = findBridge(loop, bridge.loop);
        return newBridge.gap < bridge.gap ? newBridge : bridge;
      });
  }
  return result;
}
