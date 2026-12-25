import {
  type Point2,
  type SketchConstraint,
  type SketchShape,
} from '../types/Feature';
import {
  getDistance,
  getEnds,
  getEntities,
  getPosition,
  ORIGIN,
} from '../utils/sketchEntities';
import { isIndependent } from '../utils/sketchSolver';

const TOLERANCE = 1e-3;

/**
 * Constraints that the way the last shape was drawn suggests: its clicked
 * points stay on the ones they are on, its lines stay horizontal or vertical.
 */
export function inferConstraints(
  shapes: SketchShape[],
  constraints: SketchConstraint[],
  clicks: Point2[],
): SketchConstraint[] {
  const shapeIndex = shapes.length - 1;
  const shape = shapes[shapeIndex];
  const entities = getEntities(shape, shapeIndex);
  const otherPoints = [
    ...shapes.slice(0, -1).flatMap(getEntities),
    ORIGIN,
  ].filter(({ kind }) => kind === 'point');

  const coincidences = clicks.flatMap((click): SketchConstraint[] => {
    const [point, otherPoint] = [entities, otherPoints].map((candidates) =>
      candidates.find(
        (entity) =>
          entity.kind === 'point' &&
          getDistance(getPosition(shapes, entity), click) < TOLERANCE,
      ),
    );
    return point && otherPoint
      ? [{ entities: [point, otherPoint], type: 'coincident' }]
      : [];
  });
  const directions = entities.flatMap((entity): SketchConstraint[] => {
    // The sides of a rectangle always are horizontal and vertical
    if (entity.kind !== 'edge' || !('points' in shape)) {
      return [];
    }
    const [[startX, startY], [endX, endY]] = getEnds(shapes, entity);

    if (Math.abs(startY - endY) < TOLERANCE) {
      return [{ entities: [entity], type: 'horizontal' }];
    }
    return Math.abs(startX - endX) < TOLERANCE
      ? [{ entities: [entity], type: 'vertical' }]
      : [];
  });

  return [...coincidences, ...directions].reduce<SketchConstraint[]>(
    (kept, constraint) =>
      isIndependent(shapes, [...constraints, ...kept], constraint)
        ? [...kept, constraint]
        : kept,
    [],
  );
}
