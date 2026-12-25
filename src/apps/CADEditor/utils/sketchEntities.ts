import {
  type Point2,
  type RevolveAxis,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import { type Arc, getArc, getArcPoint, getArcRatio } from './arc';

const CIRCLE_SEGMENTS = 64;
/** Two points closer than this are the same one. */
export const GAP_MAX = 1e-3;

export const ORIGIN: SketchEntity = { index: 0, kind: 'point', shape: -1 };

/** Closest point within the tolerance, otherwise closest edge. */
export function findEntityAt(
  shapes: SketchShape[],
  point: Point2,
  tolerance: number,
  canPick: (entity: SketchEntity) => boolean,
): SketchEntity | undefined {
  const entities = [ORIGIN, ...shapes.flatMap(getEntities)].filter(canPick);

  return (['point', 'edge'] as const)
    .map(
      (kind) =>
        entities
          .filter((entity) => entity.kind === kind)
          .map((entity) => ({
            distance: getDistanceTo(shapes, entity, point),
            entity,
          }))
          .filter(({ distance }) => distance < tolerance)
          .sort((a, b) => a.distance - b.distance)
          .at(0)?.entity,
    )
    .find((entity) => entity !== undefined);
}

/** Two points of an axis, unless its line no longer exists. */
export function getAxisPoints(
  shapes: SketchShape[],
  axis: RevolveAxis,
): [Point2, Point2] | undefined {
  if (axis === 'horizontal' || axis === 'vertical') {
    return [[0, 0], axis === 'horizontal' ? [1, 0] : [0, 1]];
  }
  const shape = shapes.at(axis.shape);
  const isLine =
    shape &&
    getEntityType(shapes, axis) === 'line' &&
    getEntities(shape, axis.shape).some((entity) => isSameEntity(entity, axis));

  return isLine ? getEnds(shapes, axis) : undefined;
}

/** Arc that an arc or a circle follows. */
export function getCurve(shapes: SketchShape[], { shape }: SketchEntity): Arc {
  const curve = shapes[shape];

  switch (curve.type) {
    case 'arc':
      return getArc(curve.points, curve.height);
    case 'circle':
      return toArc(curve);
    default:
      throw new Error('This shape is not round.');
  }
}

export function getDistance(a: Point2, b: Point2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function getDistanceTo(
  shapes: SketchShape[],
  entity: SketchEntity,
  point: Point2,
): number {
  const distance = getDistance(getPosition(shapes, entity), point);

  switch (getEntityType(shapes, entity)) {
    case 'circle': {
      const curve = getCurve(shapes, entity);

      return getArcRatio(curve, point) > 1
        ? Math.min(
            getDistance(getArcPoint(curve, 0), point),
            getDistance(getArcPoint(curve, 1), point),
          )
        : Math.abs(distance - curve.radius);
    }
    case 'line': {
      const [start, end] = getEnds(shapes, entity);
      const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
      const ratio =
        ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) /
        (dx * dx + dy * dy || 1);
      const clamped = Math.min(Math.max(ratio, 0), 1);

      return getDistance(
        [start[0] + clamped * dx, start[1] + clamped * dy],
        point,
      );
    }
    case 'point':
      return distance;
  }
}

/** Shapes that some entities are parts of, without the ones that follow a body. */
export function getDrawnShapes(
  shapes: SketchShape[],
  entities: SketchEntity[],
): SketchShape[] {
  return shapes.filter(
    ({ source }, index) =>
      !source && entities.some(({ shape }) => shape === index),
  );
}

/** Ends of a line. */
export function getEnds(
  shapes: SketchShape[],
  { index, shape }: SketchEntity,
): [Point2, Point2] {
  const outline = getOutline(shapes[shape]);

  return [outline[index], outline[(index + 1) % outline.length]];
}

/** Points and edges of a shape. */
export function getEntities(
  shape: SketchShape,
  shapeIndex: number,
): SketchEntity[] {
  const points = getPoints(shape);
  const edgeCount = {
    arc: 1,
    circle: 1,
    line: 1,
    polyline: points.length,
    rectangle: 4,
  };

  return [
    ...points.map((_, index) => ({
      index,
      kind: 'point' as const,
      shape: shapeIndex,
    })),
    ...Array.from({ length: edgeCount[shape.type] }, (_, index) => ({
      index,
      kind: 'edge' as const,
      shape: shapeIndex,
    })),
  ];
}

/** An arc is handled as the circle it is a part of. */
export function getEntityType(
  shapes: SketchShape[],
  { kind, shape }: SketchEntity,
): 'circle' | 'line' | 'point' {
  if (kind === 'point') {
    return 'point';
  }
  return ['arc', 'circle'].includes(shapes[shape].type) ? 'circle' : 'line';
}

export function getMiddle(a: Point2, b: Point2): Point2 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Points of the straight lines that a shape is drawn with. */
export function getOutline(shape: SketchShape): Point2[] {
  switch (shape.type) {
    case 'arc':
      return [...getSidePoints(shape.points, shape.height), shape.points[1]];
    case 'circle':
      return getArcPoints(toArc(shape));
    case 'line':
      return shape.points;
    case 'polyline': {
      const { heights = [], points } = shape;

      return points.flatMap((point, index) =>
        getSidePoints(
          [point, points[(index + 1) % points.length]],
          heights[index] ?? 0,
        ),
      );
    }
    case 'rectangle': {
      const dx = shape.width / 2;
      const dy = shape.height / 2;
      return [
        [shape.x - dx, shape.y - dy],
        [shape.x + dx, shape.y - dy],
        [shape.x + dx, shape.y + dy],
        [shape.x - dx, shape.y + dy],
      ];
    }
  }
}

/** Ends or corners of a shape, then its center if it has one. */
export function getPoints(shape: SketchShape): Point2[] {
  switch (shape.type) {
    case 'arc':
      return [...shape.points, getArc(shape.points, shape.height).center];
    case 'circle':
      return [[shape.x, shape.y]];
    case 'line':
    case 'polyline':
      return shape.points;
    case 'rectangle':
      return [...getOutline(shape), [shape.x, shape.y]];
  }
}

/** The one of a point, the middle of a line, the center of a circle. */
export function getPosition(
  shapes: SketchShape[],
  entity: SketchEntity,
): Point2 {
  if (entity.shape === ORIGIN.shape) {
    return [0, 0];
  }
  switch (getEntityType(shapes, entity)) {
    case 'circle':
      return getCurve(shapes, entity).center;
    case 'line':
      return getMiddle(...getEnds(shapes, entity));
    case 'point':
      return getPoints(shapes[entity.shape])[entity.index];
  }
}

export function getRadius(shapes: SketchShape[], entity: SketchEntity): number {
  return getCurve(shapes, entity).radius;
}

export function isSameEntity(a: SketchEntity, b: SketchEntity): boolean {
  return a.index === b.index && a.kind === b.kind && a.shape === b.shape;
}

export function isSamePoint(a: Point2, b: Point2): boolean {
  return getDistance(a, b) < GAP_MAX;
}

/** Without the last one. */
function getArcPoints(arc: Arc): Point2[] {
  const count = Math.ceil(
    (CIRCLE_SEGMENTS * Math.abs(arc.sweep)) / (2 * Math.PI),
  );
  return Array.from({ length: count }, (_, index) =>
    getArcPoint(arc, index / count),
  );
}

/** Without the last one. A side without any height is straight. */
function getSidePoints(points: Point2[], height: number): Point2[] {
  return height === 0 ? [points[0]] : getArcPoints(getArc(points, height));
}

function toArc({
  diameter,
  x,
  y,
}: Extract<SketchShape, { type: 'circle' }>): Arc {
  return { center: [x, y], radius: diameter / 2, start: 0, sweep: 2 * Math.PI };
}
