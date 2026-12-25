import {
  type Point2,
  type RevolveAxis,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import { getOutline } from './sketchProfile';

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
    shape.type !== 'circle' &&
    getEntities(shape, axis.shape).some((entity) => isSameEntity(entity, axis));

  return isLine ? getEnds(shapes, axis) : undefined;
}

export function getDistance(a: Point2, b: Point2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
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

export function getEntityType(
  shapes: SketchShape[],
  { kind, shape }: SketchEntity,
): 'circle' | 'line' | 'point' {
  if (kind === 'point') {
    return 'point';
  }
  return shapes[shape].type === 'circle' ? 'circle' : 'line';
}

export function getMiddle(a: Point2, b: Point2): Point2 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Ends or corners of a shape, then its center if it has one. */
export function getPoints(shape: SketchShape): Point2[] {
  switch (shape.type) {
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
  return getEntityType(shapes, entity) === 'line'
    ? getMiddle(...getEnds(shapes, entity))
    : getPoints(shapes[entity.shape])[entity.index];
}

export function getRadius(
  shapes: SketchShape[],
  { shape: index }: SketchEntity,
): number {
  const shape = shapes[index];

  return shape.type === 'circle' ? shape.diameter / 2 : 0;
}

export function isSameEntity(a: SketchEntity, b: SketchEntity): boolean {
  return a.index === b.index && a.kind === b.kind && a.shape === b.shape;
}

function getDistanceTo(
  shapes: SketchShape[],
  entity: SketchEntity,
  point: Point2,
): number {
  const distance = getDistance(getPosition(shapes, entity), point);

  switch (getEntityType(shapes, entity)) {
    case 'circle':
      return Math.abs(distance - getRadius(shapes, entity));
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
