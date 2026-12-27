import {
  type Point2,
  type RevolveAxis,
  type SeatRef,
  type SketchEntity,
  type SketchLineRef,
  type SketchShape,
} from '../types/Feature';
import { type Arc, getArc, getArcPoint, getArcRatio } from './arc';
import { getClosestPoint, getPathPoints } from './paths';
import { type Controls, getSplineControls } from './spline';

const CIRCLE_SEGMENTS = 64;
/** Two points closer than this are the same one. */
export const GAP_MAX = 1e-3;

export const ORIGIN: SketchEntity = { index: 0, kind: 'point', shape: -1 };

/** Two points of an axis, unless its line no longer exists. */
export function getAxisPoints(
  shapes: SketchShape[],
  axis: Exclude<RevolveAxis, SeatRef>,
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
    case 'spline':
      return Math.min(
        ...getSplinePaths(shapes[entity.shape]).map((path) =>
          getDistance(getClosestPoint(path, point), point),
        ),
      );
  }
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
    picture: 4,
    polyline: points.length,
    rectangle: 4,
    spline: 1,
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
): 'circle' | 'line' | 'point' | 'spline' {
  if (kind === 'point') {
    return 'point';
  }
  const { type } = shapes[shape];

  if (type === 'spline') {
    return type;
  }
  return ['arc', 'circle'].includes(type) ? 'circle' : 'line';
}

export function getMiddle(a: Point2, b: Point2): Point2 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Points of the straight lines that a shape is drawn with. The ones of a picture are its frame. */
export function getOutline(shape: SketchShape): Point2[] {
  switch (shape.type) {
    case 'arc':
      return [...getSidePoints(shape.points, shape.height), shape.points[1]];
    case 'circle':
      return getArcPoints(toArc(shape));
    case 'line':
      return shape.points;
    case 'picture': {
      const [[startX, startY], [endX, endY]] = shape.points;
      const [dx, dy] = [startY - endY, endX - startX].map(
        (value) => shape.ratio * value,
      );
      return [
        ...shape.points,
        [endX + dx, endY + dy],
        [startX + dx, startY + dy],
      ];
    }
    case 'polyline': {
      const { controls = [], heights = [], points } = shape;

      return points.flatMap((point, index) =>
        getSidePoints(
          [point, points[(index + 1) % points.length]],
          heights[index] ?? 0,
          controls[index],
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
    case 'spline': {
      const points = getSplinePaths(shape).flatMap((path) =>
        getPathPoints(path).slice(0, -1),
      );
      return shape.isClosed ? points : [...points, shape.points.at(-1)!];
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
    case 'spline':
      return shape.points;
    case 'picture': {
      const corners = getOutline(shape);
      return [...corners, getMiddle(corners[0], corners[2])];
    }
    case 'rectangle':
      return [...getOutline(shape), [shape.x, shape.y]];
  }
}

/** The one of a point, the middle of a line, the center of a circle, the first point of a spline. */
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
    case 'spline':
      return getPoints(shapes[entity.shape])[0];
  }
}

export function getRadius(shapes: SketchShape[], entity: SketchEntity): number {
  return getCurve(shapes, entity).radius;
}

/** Shapes that some entities are parts of. */
export function getShapes(
  shapes: SketchShape[],
  entities: SketchEntity[],
): SketchShape[] {
  return shapes.filter((_, index) =>
    entities.some(({ shape }) => shape === index),
  );
}

/** One Bézier curve between each point and the next one. */
export function getSplinePaths(shape: SketchShape): Point2[][] {
  if (shape.type !== 'spline') {
    throw new Error('This shape is not a spline.');
  }
  const { isClosed, points } = shape;

  return getSplineControls(points, isClosed).map((controls, index) => [
    points[index],
    ...controls,
    points[(index + 1) % points.length],
  ]);
}

/** Tells whether an axis belongs to the sketch of what turns around it. */
export function isOwnAxis(
  axis: RevolveAxis,
): axis is Exclude<RevolveAxis, SeatRef | SketchLineRef> {
  return typeof axis === 'string' || !('bodyId' in axis || 'sketchId' in axis);
}

export function isSameEntity(a: SketchEntity, b: SketchEntity): boolean {
  return a.index === b.index && a.kind === b.kind && a.shape === b.shape;
}

export function isSamePoint(a: Point2, b: Point2): boolean {
  return getDistance(a, b) < GAP_MAX;
}

/** Whether a shape bounds what is filled: the others only serve to place it. */
export function isUsed({
  construction,
  isDrawn,
  source,
}: SketchShape): boolean {
  return !construction && (!source || isDrawn === true);
}

export function toArc({
  diameter,
  x,
  y,
}: Extract<SketchShape, { type: 'circle' }>): Arc {
  return { center: [x, y], radius: diameter / 2, start: 0, sweep: 2 * Math.PI };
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
function getSidePoints(
  [start, end]: Point2[],
  height: number,
  controls?: Controls,
): Point2[] {
  if (controls) {
    return getPathPoints([start, ...controls, end]).slice(0, -1);
  }
  return height === 0 ? [start] : getArcPoints(getArc([start, end], height));
}
