import {
  type Point2,
  type SketchConstraint,
  type SketchEntity,
  type SketchShape,
} from '../../../types/Feature';
import { getArc, getArcPoint } from '../../../utils/arc';
import { type ConstraintType } from '../../../utils/sketchConstraints';
import {
  getDistance,
  getEntityType,
  getPosition,
  getRadius,
} from '../../../utils/sketchEntities';
import { type Fillet, isRounded } from '../../../utils/sketchFillets';
import { type SketchLabel } from './sketchShapes';

const GAP_PX = 18;
const MARGIN_PX = 14;

export type Glyph = {
  /** Index of the constraint. */
  index: number;
  offset: Point2;
  point: Point2;
  /** Position among the glyphs of the constraint. */
  position: number;
  type: ConstraintType;
};

/** Moves a label that would be under the constraints shown at the same place. */
export function avoidGlyphs(label: SketchLabel, glyphs: Glyph[]): SketchLabel {
  const [x, y] = label.offset;

  return y > 0 && glyphs.some((glyph) => isAt(glyph, label.point))
    ? { ...label, offset: [x, y + GAP_PX] }
    : label;
}

/**
 * A constraint is shown on its point if it has one, otherwise on each line or
 * circle. What holds a rounded corner together is hidden, as it covers the fillet.
 */
export function getGlyphs(
  shapes: SketchShape[],
  constraints: SketchConstraint[],
  fillets: Fillet[],
): Glyph[] {
  const glyphs: Glyph[] = [];

  constraints.forEach(({ entities, type }, index) => {
    if (
      type === 'size' ||
      (type === 'coincident' &&
        entities.every((entity) => isRounded(fillets, entity)))
    ) {
      return;
    }
    const hasPoint = getEntityType(shapes, entities[0]) === 'point';

    entities.slice(0, hasPoint ? 1 : undefined).forEach((entity, position) => {
      const point = getGlyphPoint(shapes, entity);
      const neighbours = glyphs.filter((glyph) => isAt(glyph, point));
      glyphs.push({
        index,
        offset: [MARGIN_PX + neighbours.length * GAP_PX, MARGIN_PX],
        point,
        position,
        type,
      });
    });
  });
  return glyphs;
}

function getGlyphPoint(shapes: SketchShape[], entity: SketchEntity): Point2 {
  const [x, y] = getPosition(shapes, entity);

  if (getEntityType(shapes, entity) !== 'circle') {
    return [x, y];
  }
  const shape = shapes[entity.shape];

  if (shape.type === 'arc') {
    return getArcPoint(getArc(shape.points, shape.height), 0.5);
  }
  const gap = getRadius(shapes, entity) * Math.SQRT1_2;

  return [x + gap, y - gap];
}

function isAt(glyph: Glyph, point: Point2): boolean {
  return getDistance(glyph.point, point) < 1e-3;
}
