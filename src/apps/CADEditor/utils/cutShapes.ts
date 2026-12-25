import {
  type SketchConstraint,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import { getOutline } from './sketchEntities';
import { isFillet } from './sketchSizes';

/**
 * Replaces a rectangle or a polyline by lines that its corners hold together,
 * the first one taking its place. Only its center has no equivalent.
 */
export function explodeShape(
  sketch: SketchContent,
  shapeIndex: number,
): {
  getEntity: (entity: SketchEntity) => SketchEntity | undefined;
  sketch: SketchContent;
} {
  const { constraints = [], shapes } = sketch;
  const shape = shapes[shapeIndex];

  if (shape.type !== 'polyline' && shape.type !== 'rectangle') {
    return { getEntity: (entity) => entity, sketch };
  }
  const { construction, type } = shape;
  const corners = getOutline(shape);
  const count = corners.length;
  const createEntity = (
    line: number,
    kind: SketchEntity['kind'],
    index = 0,
  ): SketchEntity => ({
    index,
    kind,
    shape: line % count === 0 ? shapeIndex : shapes.length - 1 + (line % count),
  });
  const getEntity = (entity: SketchEntity) => {
    if (entity.shape !== shapeIndex) {
      return entity;
    }
    return entity.index < count
      ? createEntity(entity.index, entity.kind)
      : undefined;
  };
  const lines = corners.map((corner, index): SketchShape => ({
    construction,
    points: [corner, corners[(index + 1) % count]],
    type: 'line',
  }));

  return {
    getEntity,
    sketch: {
      constraints: [
        ...constraints.flatMap((constraint) => {
          const [{ index, shape: firstShape }] = constraint.entities;

          return replaceEntities(
            constraint,
            // A single line has no corner
            isFillet(constraint) && firstShape === shapeIndex
              ? [
                  createEntity(index, 'point'),
                  createEntity(index + count - 1, 'point', 1),
                ]
              : constraint.entities.map(getEntity),
          );
        }),
        ...lines.map((_, index): SketchConstraint => ({
          entities: [
            createEntity(index, 'point', 1),
            createEntity(index + 1, 'point'),
          ],
          type: 'coincident',
        })),
        ...(type === 'rectangle' ? lines : []).map(
          (_, index): SketchConstraint => ({
            entities: [createEntity(index, 'edge')],
            type: index % 2 === 0 ? 'horizontal' : 'vertical',
          }),
        ),
      ],
      shapes: [...shapes.with(shapeIndex, lines[0]), ...lines.slice(1)],
    },
  };
}

/**
 * Constraints that still hold once the ends of a line, an arc or a circle move
 * along it. `getPoint` tells which point replaces each of its points, if any.
 */
export function keepConstraints(
  { constraints = [], shapes }: SketchContent,
  shapeIndex: number,
  getPoint: (index: number) => SketchEntity | undefined,
): SketchConstraint[] {
  const isLine = shapes[shapeIndex].type === 'line';

  return constraints.flatMap((constraint) => {
    const { entities, type } = constraint;
    const dependsOnLength =
      isLine &&
      entities.some(
        ({ kind, shape }) => kind === 'edge' && shape === shapeIndex,
      ) &&
      (['equal', 'fix', 'midpoint'].includes(type) ||
        (type === 'size' && entities.length === 1));

    return dependsOnLength
      ? []
      : replaceEntities(
          constraint,
          entities.map((entity) =>
            entity.kind === 'point' && entity.shape === shapeIndex
              ? getPoint(entity.index)
              : entity,
          ),
        );
  });
}

/** Empty when one of the entities no longer exists. */
function replaceEntities(
  constraint: SketchConstraint,
  entities: (SketchEntity | undefined)[],
): SketchConstraint[] {
  const existing = entities.filter((entity) => entity !== undefined);

  return existing.length === entities.length
    ? [{ ...constraint, entities: existing }]
    : [];
}
