import {
  type Point2,
  type SketchConstraint,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import { type Arc, getArcPoint, getArcRatio } from './arc';
import { explodeShape, keepConstraints } from './cutShapes';
import { removeShapes } from './sketchConstraints';
import {
  GAP_MAX,
  getCurve,
  getDistance,
  getEnds,
  getEntities,
  getEntityType,
  getPoints,
  isSamePoint,
} from './sketchEntities';
import { doFilletsFit } from './sketchFillets';
import { getIntersection, isFillet } from './sketchSizes';
import { getIndependentConstraints } from './sketchSolver';

/** Two crossings closer than twice this are the one of shapes that only touch each other. */
const TOUCH_MAX = 1e-2;

/** Where an edge crosses the trimmed one, whose ratio goes from 0 at its start to 1 at its end. */
type Crossing = { edge: SketchEntity; point: Point2; ratio: number };

type Path = Arc | [Point2, Point2];

/** Part of an edge around a point, up to what crosses it on each side. */
export function getTrimmedPart(
  shapes: SketchShape[],
  edge: SketchEntity,
  point: Point2,
): SketchShape {
  const { after, before } = findLimits(shapes, edge, point);
  const shape = shapes[edge.shape];

  return shape.type === 'circle' && !before
    ? shape
    : cutPath(getPath(shapes, edge), before?.ratio ?? 0, after?.ratio ?? 1);
}

/** Removes the part of an edge that is around a point, and holds what is left where it was cut. */
export function trimSketch(
  sketch: SketchContent,
  edge: SketchEntity,
  point: Point2,
): SketchContent {
  const { after, before } = findLimits(sketch.shapes, edge, point);
  const { getEntity, sketch: exploded } = explodeShape(sketch, edge.shape);
  const { shapes } = exploded;
  const cutEdge = getEntity(edge)!;
  const cutShape = shapes[cutEdge.shape];
  const isCircle = cutShape.type === 'circle';
  let parts: { end?: Crossing; start?: Crossing }[] = [
    ...(before ? [{ end: before }] : []),
    ...(after ? [{ start: after }] : []),
  ];

  if (parts.length === 0) {
    return removeShapes(exploded, [cutEdge.shape]);
  }
  if (isCircle && before) {
    parts = [{ end: { ...before, ratio: before.ratio + 1 }, start: after }];
  }
  const path = getPath(shapes, cutEdge);
  const [firstShape, ...otherShapes] = parts.map(
    ({ end, start }): SketchShape => ({
      ...cutPath(path, start?.ratio ?? 0, end?.ratio ?? 1),
      construction: cutShape.construction,
    }),
  );
  const newShapes = [...shapes.with(cutEdge.shape, firstShape), ...otherShapes];
  const createPoint = (part: number, index: number): SketchEntity => ({
    index,
    kind: 'point',
    shape: part === 0 ? cutEdge.shape : shapes.length,
  });
  /** The ends that are left, and the center. */
  const getPoint = (index: number) => {
    if (isCircle || index === 2) {
      return createPoint(0, 2);
    }
    const part = parts.findIndex(({ end, start }) =>
      index === 0 ? !start : !end,
    );
    return part >= 0 ? createPoint(part, index) : undefined;
  };
  const constraints = keepConstraints(exploded, cutEdge.shape, getPoint)
    .map((constraint) =>
      // The diameter becomes a radius
      isCircle &&
      constraint.type === 'size' &&
      constraint.entities.length === 1 &&
      constraint.entities[0].shape === cutEdge.shape
        ? { ...constraint, value: constraint.value / 2 }
        : constraint,
    )
    .filter(
      (constraint) =>
        !isFillet(constraint) ||
        doFilletsFit({ constraints: [constraint], shapes: newShapes }),
    );
  const attachments = parts.flatMap(({ end, start }, part) =>
    [start, end].flatMap((crossing, index): SketchConstraint[] =>
      crossing
        ? [
            {
              entities: [
                createPoint(part, index),
                getTarget(shapes, getEntity(crossing.edge)!, crossing.point),
              ],
              type: 'coincident',
            },
          ]
        : [],
    ),
  );

  if (parts.length > 1) {
    // Both parts stay on the same line or circle
    const otherEdge = { ...cutEdge, shape: shapes.length };

    attachments.push(
      ...(cutShape.type === 'line'
        ? [0, 1].map((index): SketchConstraint => ({
            entities: [createPoint(1, index), cutEdge],
            type: 'coincident',
          }))
        : (['concentric', 'equal'] as const).map((type) => ({
            entities: [cutEdge, otherEdge],
            type,
          }))),
    );
  }

  return {
    constraints: [
      ...constraints,
      ...getIndependentConstraints(newShapes, constraints, attachments),
    ],
    shapes: newShapes,
  };
}

function cutPath(path: Path, from: number, to: number): SketchShape {
  const points = [from, to].map((ratio) => getPathPoint(path, ratio));

  if (Array.isArray(path)) {
    return { points, type: 'line' };
  }
  const sweep = (to - from) * path.sweep;

  return {
    height: -Math.sign(sweep) * path.radius * (1 - Math.cos(sweep / 2)),
    points,
    type: 'arc',
  };
}

function findCrossings(shapes: SketchShape[], edge: SketchEntity): Crossing[] {
  const path = getPath(shapes, edge);

  return shapes
    .flatMap(getEntities)
    .filter(
      ({ index, kind, shape }) =>
        kind === 'edge' && (index !== edge.index || shape !== edge.shape),
    )
    .flatMap((other) => {
      const otherPath = getPath(shapes, other);
      const margin = GAP_MAX / getLength(otherPath);

      return getCommonPoints(shapes, edge, other)
        .filter((point) => {
          const ratio = getRatio(otherPath, point);

          return ratio > -margin && ratio < 1 + margin;
        })
        .map((point) => ({ edge: other, point, ratio: getRatio(path, point) }));
    });
}

/** Closest crossings on each side of a point. A circle has either both or none. */
function findLimits(
  shapes: SketchShape[],
  edge: SketchEntity,
  point: Point2,
): { after?: Crossing; before?: Crossing } {
  const path = getPath(shapes, edge);
  const isCircle = shapes[edge.shape].type === 'circle';
  const margin = GAP_MAX / getLength(path);
  const position = getRatio(path, point);
  const crossings = findCrossings(shapes, edge)
    .flatMap((crossing) =>
      // The ones of the previous and of the next turns
      (isCircle ? [-1, 0, 1] : [0]).map((turn) => ({
        ...crossing,
        ratio: crossing.ratio + turn,
      })),
    )
    .filter(({ ratio }) => isCircle || (ratio > margin && ratio < 1 - margin))
    .sort((a, b) => a.ratio - b.ratio);
  const after = crossings.find(({ ratio }) => ratio > position);
  const before = crossings.findLast(({ ratio }) => ratio <= position);

  return isCircle && after && before && after.ratio - before.ratio > 1 - margin
    ? {}
    : { after, before };
}

/** Points that two edges have in common, or would have if they were longer. */
function getCommonPoints(
  shapes: SketchShape[],
  edge: SketchEntity,
  other: SketchEntity,
): Point2[] {
  const [first, second] = [edge, other].sort(
    (a, b) =>
      Number(getEntityType(shapes, b) === 'circle') -
      Number(getEntityType(shapes, a) === 'circle'),
  );

  if (getEntityType(shapes, first) === 'line') {
    const point = getIntersection(shapes, first, second);
    return point ? [point] : [];
  }
  const { center, radius } = getCurve(shapes, first);
  /** Direction in which the common points are symmetrical. */
  let axis: Point2;
  /** Distance from the center to the line of the common points. */
  let distance: number;

  if (getEntityType(shapes, second) === 'line') {
    const [start, end] = getEnds(shapes, second);
    const length = getDistance(start, end) || 1;
    axis = [(start[1] - end[1]) / length, (end[0] - start[0]) / length];
    distance =
      (start[0] - center[0]) * axis[0] + (start[1] - center[1]) * axis[1];
  } else {
    const { center: otherCenter, radius: otherRadius } = getCurve(
      shapes,
      second,
    );
    const gap = getDistance(center, otherCenter);

    if (gap < GAP_MAX) {
      return [];
    }
    axis = [
      (otherCenter[0] - center[0]) / gap,
      (otherCenter[1] - center[1]) / gap,
    ];
    distance = (gap ** 2 + radius ** 2 - otherRadius ** 2) / (2 * gap);
  }
  const half = Math.sqrt(Math.max(radius ** 2 - distance ** 2, 0));

  if (Math.abs(distance) > radius + GAP_MAX) {
    return [];
  }
  return (half < TOUCH_MAX ? [0] : [-half, half]).map((offset) => [
    center[0] + distance * axis[0] - offset * axis[1],
    center[1] + distance * axis[1] + offset * axis[0],
  ]);
}

function getLength(path: Path): number {
  return (
    (Array.isArray(path)
      ? getDistance(...path)
      : path.radius * Math.abs(path.sweep)) || 1
  );
}

function getPath(shapes: SketchShape[], edge: SketchEntity): Path {
  return getEntityType(shapes, edge) === 'line'
    ? getEnds(shapes, edge)
    : getCurve(shapes, edge);
}

function getPathPoint(path: Path, ratio: number): Point2 {
  if (!Array.isArray(path)) {
    return getArcPoint(path, ratio);
  }
  const [start, end] = path;

  return [
    start[0] + ratio * (end[0] - start[0]),
    start[1] + ratio * (end[1] - start[1]),
  ];
}

/** Negative before the start, above 1 after the end. */
function getRatio(path: Path, point: Point2): number {
  if (Array.isArray(path)) {
    const [start, end] = path;
    const [dx, dy] = [end[0] - start[0], end[1] - start[1]];

    return (
      ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) /
      (dx * dx + dy * dy || 1)
    );
  }
  const ratio = getArcRatio(path, point);
  const turn = (2 * Math.PI) / Math.abs(path.sweep);

  return ratio > (1 + turn) / 2 ? ratio - turn : ratio;
}

/** The end of the crossing edge when it is there, otherwise the edge itself. */
function getTarget(
  shapes: SketchShape[],
  edge: SketchEntity,
  point: Point2,
): SketchEntity {
  const shape = shapes[edge.shape];
  const index =
    shape.type === 'circle'
      ? -1
      : getPoints(shape)
          .slice(0, 2)
          .findIndex((end) => isSamePoint(end, point));

  return index >= 0 ? { ...edge, index, kind: 'point' } : edge;
}
