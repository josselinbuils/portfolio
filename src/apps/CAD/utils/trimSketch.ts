import {
  type Point2,
  type SketchConstraint,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import { explodeShape, keepConstraints } from './cutShapes';
import { findCrossings } from './pathCrossings';
import {
  cutPath,
  getPathLength,
  getPathPoint,
  getPathRatio,
  type Path,
} from './paths';
import { removeShapes } from './sketchConstraints';
import {
  GAP_MAX,
  getCurve,
  getEnds,
  getEntities,
  getEntityType,
  getPoints,
  getSplinePaths,
  isSamePoint,
} from './sketchEntities';
import { doFilletsFit } from './sketchFillets';
import { toSide } from './sketchSides';
import { isFillet } from './sketchSizes';
import { getIndependentConstraints } from './sketchSolver';

/** Where an edge crosses the trimmed one, whose ratio goes from 0 at its start to 1 at its end. */
type Crossing = { edge: SketchEntity; point: Point2; ratio: number };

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
    : createPart(getPath(shapes, edge), before?.ratio ?? 0, after?.ratio ?? 1);
}

/** Removes the part of an edge that is around a point, and holds what is left where it was cut. */
export function trimSketch(
  sketch: SketchContent,
  edge: SketchEntity,
  point: Point2,
): SketchContent {
  if (getEntityType(sketch.shapes, edge) === 'spline') {
    // What would be left of it would not go through the same points
    throw new Error('A spline cannot be trimmed. Move its points instead.');
  }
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
      ...createPart(path, start?.ratio ?? 0, end?.ratio ?? 1),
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
    [start, end].flatMap((crossing, index): SketchConstraint[] => {
      const target =
        crossing &&
        getTarget(shapes, getEntity(crossing.edge)!, crossing.point);

      return target
        ? [
            {
              entities: [createPoint(part, index), target],
              type: 'coincident',
            },
          ]
        : [];
    }),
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

function createPart(path: Path, from: number, to: number): SketchShape {
  const { height, points } = toSide(cutPath(path, from, to));

  return height === 0
    ? { points, type: 'line' }
    : { height, points, type: 'arc' };
}

/** Closest crossings on each side of a point. A circle has either both or none. */
function findLimits(
  shapes: SketchShape[],
  edge: SketchEntity,
  point: Point2,
): { after?: Crossing; before?: Crossing } {
  const path = getPath(shapes, edge);
  const isCircle = shapes[edge.shape].type === 'circle';
  const margin = GAP_MAX / getPathLength(path);
  const position = getPathRatio(path, point);
  const crossings = shapes
    .flatMap(getEntities)
    .filter(
      ({ index, kind, shape }) =>
        kind === 'edge' &&
        // Only the frame of a picture has edges
        shapes[shape].type !== 'picture' &&
        (index !== edge.index || shape !== edge.shape),
    )
    .flatMap((other) =>
      (getEntityType(shapes, other) === 'spline'
        ? getSplinePaths(shapes[other.shape])
        : [getPath(shapes, other)]
      )
        .flatMap((otherPath) => findCrossings(path, otherPath))
        .map(([ratio]): Crossing => ({
          edge: other,
          point: getPathPoint(path, ratio),
          ratio,
        })),
    )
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

function getPath(shapes: SketchShape[], edge: SketchEntity): Path {
  return getEntityType(shapes, edge) === 'line'
    ? getEnds(shapes, edge)
    : getCurve(shapes, edge);
}

/** The point of the crossing edge when it is there, otherwise the edge itself, unless nothing can be held on it. */
function getTarget(
  shapes: SketchShape[],
  edge: SketchEntity,
  point: Point2,
): SketchEntity | undefined {
  const shape = shapes[edge.shape];
  const isSpline = shape.type === 'spline';
  const index =
    shape.type === 'circle'
      ? -1
      : getPoints(shape)
          .slice(0, isSpline ? undefined : 2)
          .findIndex((end) => isSamePoint(end, point));

  if (index >= 0) {
    return { ...edge, index, kind: 'point' };
  }
  return isSpline ? undefined : edge;
}
