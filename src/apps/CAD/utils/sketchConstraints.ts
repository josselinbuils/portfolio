import {
  type SketchConstraint,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import {
  getEnds,
  getEntityType,
  getPoints,
  getPosition,
  getRadius,
} from './sketchEntities';

export type ConstraintType = Exclude<SketchConstraint['type'], 'size'>;

type EntityType = ReturnType<typeof getEntityType>;

type Rule = {
  /** What it applies to, the types being in the order of `TYPES`. */
  accepts: string[];
  label: string;
  /** What to select, to complete "Select …". */
  needs: string;
};

const TYPES: EntityType[] = ['point', 'circle', 'line', 'spline'];

export const CONSTRAINT_RULES: Record<ConstraintType, Rule> = {
  coincident: {
    accepts: ['point,point', 'point,circle', 'point,line'],
    label: 'Coincident',
    needs: 'two points, or a point and a line or a circle',
  },
  concentric: {
    accepts: ['circle,circle'],
    label: 'Concentric',
    needs: 'two circles',
  },
  equal: {
    accepts: ['circle,circle', 'line,line'],
    label: 'Equal',
    needs: 'two lines or two circles',
  },
  fix: {
    accepts: ['point', 'circle', 'line'],
    label: 'Fix',
    needs: 'a point, a line or a circle',
  },
  horizontal: {
    accepts: ['line', 'point,point'],
    label: 'Horizontal',
    needs: 'a line or two points',
  },
  midpoint: {
    accepts: ['point,line'],
    label: 'Midpoint',
    needs: 'a point and a line',
  },
  parallel: {
    accepts: ['line,line'],
    label: 'Parallel',
    needs: 'two lines',
  },
  perpendicular: {
    accepts: ['line,line'],
    label: 'Perpendicular',
    needs: 'two lines',
  },
  tangent: {
    accepts: ['circle,line', 'circle,circle'],
    label: 'Tangent',
    needs: 'a circle, and a line or another circle',
  },
  vertical: {
    accepts: ['line', 'point,point'],
    label: 'Vertical',
    needs: 'a line or two points',
  },
};

const SIZE_ACCEPTS = [
  'circle',
  'line',
  'point,point',
  'point,circle',
  'point,line',
  'circle,circle',
  'circle,line',
  'line,line',
];

/** Whether the constraint applies to these entities, alone or with others. */
export function canConstrain(
  type: ConstraintType,
  selection: SketchEntity[],
  shapes: SketchShape[],
): boolean {
  const types = getTypes(shapes, getOrderedParts(shapes, selection));
  return CONSTRAINT_RULES[type].accepts.some((accepted) =>
    accepted.includes(types),
  );
}

/**
 * Applies the constraint to the whole selection, otherwise to each entity,
 * otherwise between the first one and each other. Empty when it does not suit.
 */
export function createConstraints(
  type: ConstraintType,
  selection: SketchEntity[],
  shapes: SketchShape[],
): SketchConstraint[] {
  const { accepts } = CONSTRAINT_RULES[type];
  const entities = getOrderedParts(shapes, selection);
  const groups = [
    [entities],
    entities.map((entity) => [entity]),
    entities.slice(1).map((entity) => [entities[0], entity]),
  ].find(
    (candidates) =>
      candidates.length > 0 &&
      candidates.every((group) => accepts.includes(getTypes(shapes, group))),
  );

  return (groups ?? []).map((group) =>
    type === 'fix'
      ? { at: getValues(shapes, group[0]), entities: group, type }
      : { entities: group, type },
  );
}

/** Entities in the order the sizes expect them, undefined when they have no size. */
export function getSizeEntities(
  shapes: SketchShape[],
  selection: SketchEntity[],
): SketchEntity[] | undefined {
  const entities = getOrderedParts(shapes, selection);

  return SIZE_ACCEPTS.includes(getTypes(shapes, entities))
    ? entities
    : undefined;
}

/** Coordinates of the points of an entity, then its radius if it has one. */
export function getValues(
  shapes: SketchShape[],
  entity: SketchEntity,
): number[] {
  switch (getEntityType(shapes, entity)) {
    case 'circle':
      return [...getPosition(shapes, entity), getRadius(shapes, entity)];
    case 'line':
      return getEnds(shapes, entity).flat();
    case 'point':
      return getPosition(shapes, entity);
    case 'spline':
      return getPoints(shapes[entity.shape]).flat();
  }
}

export function isConstraintType(value: string): value is ConstraintType {
  return value in CONSTRAINT_RULES;
}

/** Also removes the constraints of the shapes. */
export function removeShapes(
  { constraints = [], shapes }: SketchContent,
  removedIndexes: number[],
): SketchContent {
  return {
    constraints: constraints
      .filter(({ entities }) =>
        entities.every(({ shape }) => !removedIndexes.includes(shape)),
      )
      .map((constraint) => ({
        ...constraint,
        entities: constraint.entities.map((entity) => ({
          ...entity,
          shape:
            entity.shape -
            removedIndexes.filter((index) => index < entity.shape).length,
        })),
      })),
    shapes: shapes.filter((_, index) => !removedIndexes.includes(index)),
  };
}

/** Forgets the edges of the bodies that are not drawn and that nothing is measured from. */
export function removeUnusedSources(sketch: SketchContent): SketchContent {
  const { constraints = [], shapes } = sketch;

  return removeShapes(
    sketch,
    shapes.flatMap(({ isDrawn, source }, index) =>
      source &&
      !isDrawn &&
      !constraints.some(({ entities }) =>
        entities.some(({ shape }) => shape === index),
      )
        ? [index]
        : [],
    ),
  );
}

/** A whole line, arc or circle is its only edge, but the other shapes have several ones or no size. */
function getOrderedParts(
  shapes: SketchShape[],
  entities: SketchEntity[],
): SketchEntity[] {
  return entities
    .filter(
      ({ kind, shape }) =>
        kind !== 'shape' ||
        ['arc', 'circle', 'line'].includes(shapes[shape].type),
    )
    .map((entity): SketchEntity =>
      entity.kind === 'shape' ? { ...entity, kind: 'edge' } : entity,
    )
    .sort(
      (a, b) =>
        TYPES.indexOf(getEntityType(shapes, a)) -
        TYPES.indexOf(getEntityType(shapes, b)),
    );
}

function getTypes(shapes: SketchShape[], entities: SketchEntity[]): string {
  return entities.map((entity) => getEntityType(shapes, entity)).join(',');
}
