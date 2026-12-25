import {
  type Point2,
  type SketchContent,
  type SketchShape,
} from '../types/Feature';
import {
  GAP_MAX,
  getEnds,
  getEntities,
  getOutline,
  isSameEntity,
  isSamePoint,
} from './sketchEntities';
import { type Fillet, getFillets, getShortenedEnds } from './sketchFillets';

type Side = {
  /** An arc when it is not 0. */
  height: number;
  points: Point2[];
  /** Position of its shape in the sketch. */
  rank: number;
};

/**
 * Closed shapes of a sketch: the lines and the arcs whose ends meet form
 * polylines, the others are left out, like the construction ones and what only
 * follows a body.
 */
export function getClosedShapes(sketch: SketchContent): SketchShape[] {
  const { shapes } = sketch;
  const isUsed = ({ construction, source }: SketchShape) =>
    !construction && !source;
  const fillets = getFillets(sketch).filter(({ lines }) =>
    lines.every(({ shape }) => isUsed(shapes[shape])),
  );
  const closedShapes: { rank: number; shape: SketchShape }[] = [];
  const openSides: Side[] = [];

  shapes.forEach((shape, rank) => {
    if (!isUsed(shape)) {
      return;
    }
    if (shape.type === 'arc') {
      openSides.push({ height: shape.height, points: shape.points, rank });
      return;
    }
    if (shape.type === 'circle') {
      closedShapes.push({ rank, shape });
      return;
    }
    const sides = getRoundedSides(shapes, rank, fillets);

    if (shape.type === 'line') {
      openSides.push(...sides);
    } else {
      closedShapes.push({
        rank,
        shape: fillets.some(({ lines }) => lines[0].shape === rank)
          ? createClosedShape(sides)
          : shape,
      });
    }
  });
  let sides = removeOpenSides(openSides);

  while (sides.length > 0) {
    const path = [sides[0]];
    let start = -1;

    // There is always a next side, so it ends up on a point already seen
    while (start < 0) {
      const [, end] = path[path.length - 1].points;
      const next = sides.find(
        (side) =>
          !path.some((other) => isSameSide(other, side)) &&
          side.points.some((point) => isSamePoint(point, end)),
      )!;
      const side = isSamePoint(next.points[0], end) ? next : reverse(next);

      path.push(side);
      start = path.findIndex(({ points: [point] }) =>
        isSamePoint(point, side.points[1]),
      );
    }
    const loop = path.slice(start);

    closedShapes.push({
      rank: Math.min(...loop.map(({ rank }) => rank)),
      shape: createClosedShape(loop),
    });
    sides = removeOpenSides(
      sides.filter((side) => !loop.some((other) => isSameSide(other, side))),
    );
  }

  // In the order they were drawn, so that a new shape does not renumber them
  return closedShapes.sort((a, b) => a.rank - b.rank).map(({ shape }) => shape);
}

/** Closed shapes to fill when none was picked. */
export function getDefaultProfiles(closedShapes: SketchShape[]): number[] {
  return getNestingDepths(closedShapes).flatMap((depth, index) =>
    depth % 2 === 0 ? [index] : [],
  );
}

/**
 * Number of shapes each shape is inside of. Odd ones are holes: a circle inside
 * a rectangle cuts it.
 */
export function getNestingDepths(shapes: SketchShape[]): number[] {
  const outlines = shapes.map(getOutline);

  return outlines.map(
    (outline, index) =>
      outlines.filter(
        (other, otherIndex) =>
          otherIndex !== index &&
          outline.every((point) => isInside(point, other)),
      ).length,
  );
}

/** Even-odd rule. */
export function isInside([x, y]: Point2, outline: Point2[]): boolean {
  let inside = false;

  outline.forEach(([ax, ay], index) => {
    const [bx, by] = outline.at(index - 1) as Point2;

    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      inside = !inside;
    }
  });
  return inside;
}

function createClosedShape(sides: Side[]): SketchShape {
  const usedSides = sides.filter(
    ({ points: [start, end] }) => !isSamePoint(start, end),
  );
  const points = usedSides.map(({ points: [start] }) => start);

  return usedSides.some(({ height }) => height !== 0)
    ? {
        heights: usedSides.map(({ height }) => height),
        points,
        type: 'polyline',
      }
    : { points, type: 'polyline' };
}

/** Lines of a shape, each one followed by the fillet of its end when it has one. */
function getRoundedSides(
  shapes: SketchShape[],
  rank: number,
  fillets: Fillet[],
): Side[] {
  return getEntities(shapes[rank], rank)
    .filter(({ kind }) => kind === 'edge')
    .flatMap((edge) => [
      {
        height: 0,
        points: getShortenedEnds(getEnds(shapes, edge), edge, fillets),
        rank,
      },
      ...fillets
        .filter(({ lines }) => isSameEntity(lines[1], edge))
        .map(({ ends, height }) => reverse({ height, points: ends, rank })),
    ]);
}

/** Two arcs with the same ends can be on both sides of their line. */
function isSameSide(side: Side, other: Side): boolean {
  return [other, reverse(other)].some(
    ({ height, points }) =>
      Math.abs(height - side.height) < GAP_MAX &&
      points.every((point, index) => isSamePoint(point, side.points[index])),
  );
}

/** Leaves the sides that have another one at each end. */
function removeOpenSides(sides: Side[]): Side[] {
  const kept = sides.filter((side) =>
    side.points.every((point) =>
      sides.some(
        (other) =>
          !isSameSide(other, side) &&
          other.points.some((end) => isSamePoint(end, point)),
      ),
    ),
  );
  return kept.length < sides.length ? removeOpenSides(kept) : kept;
}

function reverse({ height, points: [start, end], rank }: Side): Side {
  return { height: -height, points: [end, start], rank };
}
