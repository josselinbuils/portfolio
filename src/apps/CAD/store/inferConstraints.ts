import {
  type Point2,
  type SketchConstraint,
  type SketchShape,
} from '../types/Feature';
import {
  GAP_MAX,
  getDistance,
  getDistanceTo,
  getEnds,
  getEntities,
  getEntityType,
  getPosition,
} from '../utils/sketchEntities';
import { findLinesAt, findLink, isPerpendicularTo } from '../utils/sketchLinks';
import { getIndependentConstraints } from '../utils/sketchSolver';

/**
 * Constraints that the way the last shape was drawn suggests: its clicked
 * points stay on what they are on, its lines stay horizontal, vertical or at a
 * right angle from where they start.
 */
export function inferConstraints(
  shapes: SketchShape[],
  constraints: SketchConstraint[],
  clicks: Point2[],
): SketchConstraint[] {
  const shapeIndex = shapes.length - 1;
  const shape = shapes[shapeIndex];
  const entities = getEntities(shape, shapeIndex);
  const others = shapes.slice(0, -1);

  const links = clicks.flatMap((click): SketchConstraint[] => {
    const link = findLink(others, click);
    const point = entities.find(
      (entity) =>
        entity.kind === 'point' &&
        getDistance(getPosition(shapes, entity), click) < GAP_MAX,
    );

    if (!link) {
      return [];
    }
    if (point) {
      return [{ entities: [point, link.entity], type: link.type }];
    }
    // Otherwise a circle or an arc goes through the click
    const curve = entities.find(
      (entity) =>
        getEntityType(shapes, entity) === 'circle' &&
        getDistanceTo(shapes, entity, click) < GAP_MAX,
    );

    if (!curve) {
      return [];
    }
    if (link.entity.kind === 'point') {
      return [{ entities: [link.entity, curve], type: 'coincident' }];
    }
    const [x, y] = getPosition(shapes, curve);

    return getEntityType(shapes, link.entity) === 'line' &&
      isPerpendicularTo(shapes, link.entity, [click[0] - x, click[1] - y])
      ? [{ entities: [curve, link.entity], type: 'tangent' }]
      : [];
  });
  const directions = entities.flatMap((entity): SketchConstraint[] => {
    // The sides of a rectangle always are horizontal and vertical
    if (
      shape.type === 'rectangle' ||
      getEntityType(shapes, entity) !== 'line'
    ) {
      return [];
    }
    const [[startX, startY], [endX, endY]] = getEnds(shapes, entity);

    if (Math.abs(startY - endY) < GAP_MAX) {
      return [{ entities: [entity], type: 'horizontal' }];
    }
    if (Math.abs(startX - endX) < GAP_MAX) {
      return [{ entities: [entity], type: 'vertical' }];
    }
    const lines =
      shape.type === 'line' && clicks.length > 1
        ? findLinesAt(others, [startX, startY]).filter((line) =>
            isPerpendicularTo(shapes, line, [endX - startX, endY - startY]),
          )
        : [];
    return lines
      .slice(0, 1)
      .map((line) => ({ entities: [line, entity], type: 'perpendicular' }));
  });

  return getIndependentConstraints(shapes, constraints, [
    ...links,
    ...directions,
  ]);
}
