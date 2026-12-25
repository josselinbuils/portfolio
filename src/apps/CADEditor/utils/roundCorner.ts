import {
  type Point2,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
  type SketchSize,
} from '../types/Feature';
import { explodeShape, keepConstraints } from './cutShapes';
import {
  getDistance,
  getEnds,
  getEntities,
  getOutline,
  getPosition,
  isSameEntity,
  isSamePoint,
} from './sketchEntities';
import { doFilletsFit, getArms } from './sketchFillets';
import { areParallel, getIntersection, isFillet } from './sketchSizes';
import { getIndependentConstraints } from './sketchSolver';

const RADIUS_MIN = 1e-3;
/** Part of the shortest line that a fillet takes by default. */
const TAKEN_RATIO = 0.25;

/** Points of the corner between two straight lines: one of a shape, or one of each line. */
export function findCorner(
  shapes: SketchShape[],
  point: SketchEntity,
): SketchEntity[] | undefined {
  const isDrawn = (entity: SketchEntity, ...types: SketchShape['type'][]) =>
    entity.shape >= 0 &&
    !shapes[entity.shape].source &&
    types.includes(shapes[entity.shape].type);

  if (isDrawn(point, 'polyline', 'rectangle')) {
    // Not the center
    return point.index < getOutline(shapes[point.shape]).length
      ? [point]
      : undefined;
  }
  if (isDrawn(point, 'line')) {
    const position = getPosition(shapes, point);
    const others = shapes
      .flatMap(getEntities)
      .filter(
        (entity) =>
          entity.kind === 'point' &&
          entity.shape !== point.shape &&
          isDrawn(entity, 'line') &&
          isSamePoint(getPosition(shapes, entity), position),
      );
    return others.length === 1 ? [point, others[0]] : undefined;
  }
}

/**
 * Rounds a corner, or the one that two lines have once they are cut or extended
 * up to each other. The index is the one of its radius among the constraints.
 */
export function roundCorner(
  initialSketch: SketchContent,
  entities: SketchEntity[],
  labelDistance: number,
): { index: number; sketch: SketchContent } {
  const [first, second] = entities as [SketchEntity, SketchEntity?];
  const { corner, sketch } = second
    ? joinLines(initialSketch, first, second)
    : {
        corner: findCorner(initialSketch.shapes, first),
        sketch: initialSketch,
      };

  if (!corner) {
    throw new Error('Only the corner of two straight lines can be rounded.');
  }
  const { constraints = [], shapes } = sketch;
  const index = constraints.findIndex(
    (constraint) =>
      isFillet(constraint) &&
      constraint.entities.every((entity) =>
        corner.some((point) => isSameEntity(point, entity)),
      ),
  );

  if (index >= 0) {
    return { index, sketch };
  }
  const newConstraints = [
    ...constraints,
    ...(corner.length > 1
      ? getIndependentConstraints(shapes, constraints, [
          { entities: corner, type: 'coincident' },
        ])
      : []),
  ];
  const directions = getArms(shapes, corner)!.map(
    ({ corner: start, end }): Point2 => [end[0] - start[0], end[1] - start[1]],
  );
  const lengths = directions.map(([x, y]) => Math.hypot(x, y));
  const [x, y] = [0, 1].map(
    (axis) =>
      directions[0][axis] / lengths[0] + directions[1][axis] / lengths[1],
  );
  // The label is in front of the corner
  const width = Math.hypot(x, y) || 1;
  const createSize = (value: number): SketchSize => ({
    entities: corner,
    measure: 'fillet',
    offset: [(-labelDistance * x) / width, (-labelDistance * y) / width],
    type: 'size',
    value,
  });
  // Half of the sum of the directions is the cosine of half of the angle
  const slope = Math.sqrt(Math.max(4 / (x * x + y * y || 1) - 1, 0));
  const defaultRadius = Number(
    (TAKEN_RATIO * Math.min(...lengths) * slope).toPrecision(1),
  );
  const candidates = [
    constraints.findLast(isFillet)?.value ?? defaultRadius,
    defaultRadius,
    ...Array.from({ length: 8 }, (_, power) => defaultRadius / 2 ** power),
  ];
  const size = candidates
    .filter((radius) => radius > RADIUS_MIN)
    .map(createSize)
    .find((candidate) =>
      doFilletsFit({ constraints: [...newConstraints, candidate], shapes }),
    );

  if (!size) {
    throw new Error('There is no room for a fillet between these lines.');
  }
  return {
    index: newConstraints.length,
    sketch: { constraints: [...newConstraints, size], shapes },
  };
}

/** Each line keeps its longest part. */
function joinLines(
  initialSketch: SketchContent,
  first: SketchEntity,
  second: SketchEntity,
): { corner: SketchEntity[]; sketch: SketchContent } {
  let lines = [first, second];
  let sketch = initialSketch;

  if (first.shape === second.shape) {
    const count = getOutline(sketch.shapes[first.shape]).length;
    const common = lines.find(
      ({ index }, position) =>
        (lines[1 - position].index + 1) % count === index,
    );
    if (common) {
      return { corner: [{ ...common, kind: 'point' }], sketch };
    }
  }
  for (const position of [0, 1]) {
    const exploded = explodeShape(sketch, lines[position].shape);
    lines = lines.map((line) => exploded.getEntity(line)!);
    sketch = exploded.sketch;
  }
  const [line, otherLine] = lines;
  const point = getIntersection(sketch.shapes, line, otherLine);

  if (!point || areParallel(sketch.shapes, line, otherLine)) {
    throw new Error('These lines are parallel, so they have no corner.');
  }
  const corner = lines.map(({ shape }): SketchEntity => {
    const ends = getEnds(sketch.shapes, { index: 0, kind: 'edge', shape });
    const [start, end] = ends.map((other) => getDistance(other, point));
    const index = start < end ? 0 : 1;

    if (!isSamePoint(ends[index], point)) {
      sketch = {
        constraints: keepConstraints(sketch, shape, (other) =>
          other === index ? undefined : { index: other, kind: 'point', shape },
        ),
        shapes: sketch.shapes.with(shape, {
          construction: sketch.shapes[shape].construction,
          points: ends.with(index, point),
          type: 'line',
        }),
      };
    }
    return { index, kind: 'point', shape };
  });

  return { corner, sketch };
}
