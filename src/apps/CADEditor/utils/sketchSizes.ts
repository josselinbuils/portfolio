import {
  type Point2,
  type SketchConstraint,
  type SketchEntity,
  type SketchShape,
  type SketchSize,
} from '../types/Feature';
import {
  getEnds,
  getEntityType,
  getMiddle,
  getPosition,
  getRadius,
} from './sketchEntities';

/** Two lines at less than this angle are measured by their distance. */
const PARALLEL_ANGLE_MAX = 0.01;

export function areParallel(
  shapes: SketchShape[],
  first: SketchEntity,
  second: SketchEntity,
): boolean {
  const angle = Math.abs(
    getTurn(getDirection(shapes, first), getDirection(shapes, second)),
  );
  return Math.min(angle, 180 - angle) < PARALLEL_ANGLE_MAX;
}

/** Prepares the size that suits the entities and the position of its text. */
export function createSize(
  shapes: SketchShape[],
  entities: SketchEntity[],
  label: Point2,
): SketchSize {
  const size: SketchSize = {
    entities,
    measure: getMeasure(shapes, entities, label),
    offset: [0, 0],
    type: 'size',
    value: 0,
  };
  const [x, y] = getAnchor(shapes, size);

  return {
    ...size,
    offset: [label[0] - x, label[1] - y],
    value: Math.abs(measure(shapes, size)),
  };
}

/** Point the text follows. */
export function getAnchor(shapes: SketchShape[], size: SketchSize): Point2 {
  const [first, second] = size.entities;

  return (
    (isAngle(size) && getIntersection(shapes, first, second)) ||
    getMiddle(...getSizeEnds(shapes, size))
  );
}

export function getDirection(
  shapes: SketchShape[],
  entity: SketchEntity,
): Point2 {
  const [start, end] = getEnds(shapes, entity);

  return [end[0] - start[0], end[1] - start[1]];
}

/** Point where two endless lines meet. */
export function getIntersection(
  shapes: SketchShape[],
  first: SketchEntity,
  second: SketchEntity,
): Point2 | undefined {
  const [start] = getEnds(shapes, first);
  const [otherStart] = getEnds(shapes, second);
  const direction = getDirection(shapes, first);
  const otherDirection = getDirection(shapes, second);
  const divisor = cross(direction, otherDirection);

  if (divisor === 0) {
    return;
  }
  const ratio =
    cross(
      [otherStart[0] - start[0], otherStart[1] - start[1]],
      otherDirection,
    ) / divisor;

  return [start[0] + ratio * direction[0], start[1] + ratio * direction[1]];
}

/** Signed distance of a point to an endless line. */
export function getOffsetFromLine(
  shapes: SketchShape[],
  [x, y]: Point2,
  line: SketchEntity,
): number {
  const [[startX, startY]] = getEnds(shapes, line);
  const direction = getDirection(shapes, line);

  return (
    cross(direction, [x - startX, y - startY]) / (Math.hypot(...direction) || 1)
  );
}

/** Points between which a size is measured, the center twice for a circle. */
export function getSizeEnds(
  shapes: SketchShape[],
  { entities }: Pick<SketchSize, 'entities'>,
): [Point2, Point2] {
  const [first, second = first] = entities;
  const start = getPosition(shapes, first);

  if (getEntityType(shapes, second) !== 'line') {
    return [start, getPosition(shapes, second)];
  }
  if (first === second) {
    return getEnds(shapes, first);
  }
  const [dx, dy] = getDirection(shapes, second);
  const distance = getOffsetFromLine(shapes, start, second);
  const length = Math.hypot(dx, dy) || 1;

  return [
    start,
    [start[0] + (distance * dy) / length, start[1] - (distance * dx) / length],
  ];
}

/** Signed angle in degrees between two directions. */
export function getTurn(from: Point2, to: Point2): number {
  return (
    (Math.atan2(cross(from, to), from[0] * to[0] + from[1] * to[1]) * 180) /
    Math.PI
  );
}

export function isAngle({ measure: type }: SketchSize): boolean {
  return type === 'angle' || type === 'supplement';
}

/** Fillets only change how a corner is drawn: the lines keep their lengths and sizes. */
export function isFillet(
  constraint: SketchConstraint,
): constraint is SketchSize & { measure: 'fillet' } {
  return constraint.type === 'size' && constraint.measure === 'fillet';
}

/** Current measure, whose sign tells on which side the second entity is. */
export function measure(shapes: SketchShape[], size: SketchSize): number {
  const [first, second] = size.entities as [SketchEntity, SketchEntity?];

  if (second && isAngle(size)) {
    const [x, y] = getDirection(shapes, second);
    const sign = size.measure === 'supplement' ? -1 : 1;

    return getTurn(getDirection(shapes, first), [sign * x, sign * y]);
  }
  if (isFillet(size)) {
    return size.value;
  }
  if (!second && getEntityType(shapes, first) === 'circle') {
    // The size of an arc is its radius
    return (
      getRadius(shapes, first) * (shapes[first.shape].type === 'arc' ? 1 : 2)
    );
  }
  const [start, end] = getSizeEnds(shapes, size);

  switch (size.measure) {
    case 'horizontal':
      return end[0] - start[0];
    case 'vertical':
      return end[1] - start[1];
    default:
      return second && getEntityType(shapes, second) === 'line'
        ? getOffsetFromLine(shapes, start, second)
        : Math.hypot(end[0] - start[0], end[1] - start[1]);
  }
}

function cross(a: Point2, b: Point2): number {
  return a[0] * b[1] - a[1] * b[0];
}

function getMeasure(
  shapes: SketchShape[],
  entities: SketchEntity[],
  label: Point2,
): SketchSize['measure'] {
  const [first, second] = entities as [SketchEntity, SketchEntity?];
  const types = entities.map((entity) => getEntityType(shapes, entity));

  if (second && types.every((type) => type === 'line')) {
    const direction = getDirection(shapes, first);
    const otherDirection = getDirection(shapes, second);
    const intersection = getIntersection(shapes, first, second);

    if (!intersection || areParallel(shapes, first, second)) {
      return 'distance';
    }
    // The text is in the angle when it is on the same side of both lines
    const relative: Point2 = [
      label[0] - intersection[0],
      label[1] - intersection[1],
    ];
    return cross(relative, otherDirection) * cross(direction, relative) > 0
      ? 'angle'
      : 'supplement';
  }
  // The text is above or below the points, on their sides, or along them
  const [start, end] = getSizeEnds(shapes, { entities });
  const [isBetweenX, isBetweenY] = [0, 1].map(
    (axis) =>
      label[axis] > Math.min(start[axis], end[axis]) &&
      label[axis] < Math.max(start[axis], end[axis]),
  );
  const isSlanted = start.every(
    (value, axis) => Math.abs(value - end[axis]) > 1e-6,
  );
  const isToLine = second && types.includes('line');

  if (!isSlanted || isToLine || isBetweenX === isBetweenY) {
    return 'distance';
  }
  return isBetweenX ? 'horizontal' : 'vertical';
}
