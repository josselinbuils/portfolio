import {
  type Point2,
  type SketchConstraint,
  type SketchEntity,
  type SketchShape,
  type SketchSize,
} from '@/apps/CADEditor/types/Feature';
import { dot, getPlaneAxes } from '@/apps/CADEditor/utils/plane';
import {
  type ConstraintType,
  createConstraints,
  getSizeEntities,
} from '@/apps/CADEditor/utils/sketchConstraints';
import {
  getDistance,
  getPoints,
  ORIGIN,
} from '@/apps/CADEditor/utils/sketchEntities';
import { getAnchor } from '@/apps/CADEditor/utils/sketchSizes';
import {
  createEquation,
  getIndependentConstraints,
} from '@/apps/CADEditor/utils/sketchSolver';

import {
  type FusionConstraint,
  type FusionDimension,
  type FusionSketch,
} from '../types/FusionTimeline';
import { tidy, toDegrees, toLength } from './geometry';
import { type SketchSpace } from './toSketchShape';

type Context = SketchSpace & {
  /** By the name of a point or of a curve in Fusion. */
  entities: ReadonlyMap<string, SketchEntity[]>;
  /** Whether what is horizontal in Fusion is vertical in CADEditor. */
  isTurned: boolean;
  shapes: SketchShape[];
};

const CONSTRAINT_TYPES: Partial<Record<string, ConstraintType>> = {
  CoincidentConstraint: 'coincident',
  ConcentricConstraint: 'concentric',
  EqualConstraint: 'equal',
  HorizontalConstraint: 'horizontal',
  HorizontalPointsConstraint: 'horizontal',
  MidPointConstraint: 'midpoint',
  ParallelConstraint: 'parallel',
  PerpendicularConstraint: 'perpendicular',
  TangentConstraint: 'tangent',
  VerticalConstraint: 'vertical',
  VerticalPointsConstraint: 'vertical',
};
/** What does not hold would move the sketch once it is edited. */
const ERROR_MAX = 5e-3;
/** Properties of the constraints of Fusion that name what they apply to. */
const KEYS = [
  'curveOne',
  'curveTwo',
  'entity',
  'entityOne',
  'entityTwo',
  'line',
  'lineOne',
  'lineTwo',
  'midPointCurve',
  'point',
  'pointOne',
  'pointTwo',
];
/** Checking them against each other takes too long in a larger sketch. */
const MAX_CHECKED_SHAPES = 60;
/** Two points closer than this are the same one. */
const POINT_GAP_MAX = 1e-3;

/** Constraints and sizes of a sketch that CADEditor has too. */
export function convertConstraints(
  sketch: FusionSketch,
  shapes: SketchShape[],
  indexes: ReadonlyMap<string, number>,
  space: SketchSpace,
): SketchConstraint[] {
  const context: Context = {
    ...space,
    entities: findEntities(sketch, shapes, indexes, space),
    isTurned:
      Math.abs(dot(getPlaneAxes(space.support).x, sketch.xDirection)) < 0.5,
    shapes,
  };
  const constraints = [
    ...joinPoints(context),
    ...fixProjections(sketch, context),
    ...sketch.constraints.flatMap((constraint) =>
      convertConstraint(constraint, context),
    ),
    ...sketch.dimensions.flatMap(
      (dimension) => convertDimension(dimension, context) ?? [],
    ),
  ].filter(
    (constraint) =>
      isUseful(constraint, shapes) && isSatisfied(constraint, shapes),
  );

  return shapes.length > MAX_CHECKED_SHAPES
    ? constraints
    : getIndependentConstraints(shapes, [], constraints);
}

function convertConstraint(
  constraint: FusionConstraint,
  { entities, isTurned, shapes }: Context,
): SketchConstraint[] {
  const type = CONSTRAINT_TYPES[constraint.type];
  const parts = readEntities(constraint, entities);

  return type && parts
    ? createConstraints(isTurned ? turn(type) : type, parts, shapes)
    : [];
}

/** Undefined when it does not suit CADEditor. */
function convertDimension(
  dimension: FusionDimension,
  { entities, isTurned, shapes, toPlane }: Context,
): SketchSize | undefined {
  const { isDriving, orientation = '', textPosition, type, value } = dimension;
  const parts = readEntities(dimension, entities);
  const sizeEntities = parts && getSizeEntities(shapes, parts);

  if (!isDriving || !sizeEntities) {
    return;
  }
  const isAngular = type === 'SketchAngularDimension';
  const direction = (['horizontal', 'vertical'] as const).find((name) =>
    orientation.toLowerCase().startsWith(name),
  );
  const measures: SketchSize['measure'][] = isAngular
    ? ['angle', 'supplement']
    : [direction ? (isTurned ? turn(direction) : direction) : 'distance'];
  const size = measures
    .map((measure): SketchSize => ({
      entities: sizeEntities,
      measure,
      offset: [0, 0],
      type: 'size',
      value: isAngular
        ? toDegrees(value)
        : tidy(getScale(type, shapes, sizeEntities) * toLength({ value })),
    }))
    .find((candidate) => isSatisfied(candidate, shapes));

  if (!size) {
    return;
  }
  const [anchorX, anchorY] = getAnchor(shapes, size);
  const [x, y] = toPlane(textPosition);

  return {
    ...size,
    offset: [x - anchorX, y - anchorY].map(
      (offset) => Math.round(offset * 100) / 100 + 0,
    ) as Point2,
  };
}

/** Names the points and the edges of the shapes like Fusion. Several shapes can share a point. */
function findEntities(
  { curves, originPoint, points }: FusionSketch,
  shapes: SketchShape[],
  indexes: ReadonlyMap<string, number>,
  { toPlane }: SketchSpace,
): Map<string, SketchEntity[]> {
  const entities = new Map<string, SketchEntity[]>();
  const positions = new Map(
    points.map(({ geometry, id }) => [id, toPlane(geometry)]),
  );
  const addPoint = (id: string, entity: SketchEntity) =>
    entities.set(id, [...(entities.get(id) ?? []), entity]);
  const origin = positions.get(originPoint ?? '');

  if (originPoint && origin && getDistance(origin, [0, 0]) < POINT_GAP_MAX) {
    addPoint(originPoint, ORIGIN);
  }
  curves.forEach((curve) => {
    const shape = indexes.get(curve.id);

    if (shape === undefined) {
      return;
    }
    entities.set(curve.id, [{ index: 0, kind: 'edge', shape }]);

    for (const id of [
      curve.startSketchPoint,
      curve.endSketchPoint,
      curve.centerSketchPoint,
    ]) {
      const position = positions.get(id ?? '');
      // A shape that follows a body may be drawn the other way
      const index = getPoints(shapes[shape]).findIndex(
        (point) => position && getDistance(point, position) < POINT_GAP_MAX,
      );
      if (id && index >= 0) {
        addPoint(id, { index, kind: 'point', shape });
      }
    }
  });
  return entities;
}

/** What was projected in Fusion does not move alone, even when it does not follow a body anymore. */
function fixProjections(
  { curves }: FusionSketch,
  { entities, shapes }: Context,
): SketchConstraint[] {
  return curves
    .filter(({ isReference }) => isReference)
    .flatMap(({ id }) =>
      createConstraints('fix', entities.get(id) ?? [], shapes),
    );
}

/** The size of an arc is its radius, the one of a circle its diameter. */
function getScale(
  type: string,
  shapes: SketchShape[],
  [{ shape }]: SketchEntity[],
): number {
  const isArc = shapes.at(shape)?.type === 'arc';

  switch (type) {
    case 'SketchDiameterDimension':
      return isArc ? 0.5 : 1;
    case 'SketchRadialDimension':
      return isArc ? 1 : 2;
    default:
      return 1;
  }
}

function isSatisfied(
  constraint: SketchConstraint,
  shapes: SketchShape[],
): boolean {
  return createEquation(constraint, shapes)
    .getErrors(shapes)
    .every((error) => Math.abs(error) < ERROR_MAX);
}

/** The shapes that follow a body do not need any constraint. */
function isUseful(
  { entities }: SketchConstraint,
  shapes: SketchShape[],
): boolean {
  return entities.some(({ shape }) => shape >= 0 && !shapes[shape].source);
}

function joinPoints({ entities, shapes }: Context): SketchConstraint[] {
  return [...entities.values()].flatMap(([first, ...others]) =>
    others.flatMap((other) =>
      createConstraints('coincident', [first, other], shapes),
    ),
  );
}

/** Undefined when it applies to something that is not in the sketch. */
function readEntities(
  constraint: FusionConstraint,
  entities: Context['entities'],
): SketchEntity[] | undefined {
  const parts = KEYS.filter((key) => key in constraint).map((key) => {
    const name = constraint[key];
    return typeof name === 'string' ? entities.get(name)?.at(0) : undefined;
  });

  return parts.length > 0 && parts.every((part) => part !== undefined)
    ? parts
    : undefined;
}

function turn<Type extends string>(type: Type): Type {
  const turned: Partial<Record<string, string>> = {
    horizontal: 'vertical',
    vertical: 'horizontal',
  };
  return (turned[type] ?? type) as Type;
}
