import {
  type Point2,
  type SketchConstraint,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import {
  GAP_MAX,
  getDistance,
  getDistanceTo,
  getEnds,
  getEntities,
  getEntityType,
  getMiddle,
  getPosition,
  ORIGIN,
} from './sketchEntities';
import { getDirection } from './sketchSizes';

/** Cosine below which two lines are at a right angle. */
const COSINE_MAX = 1e-6;

/** What a constraint can hold a point on. A spline cannot. */
export type Link = {
  entity: SketchEntity;
  type: Extract<SketchConstraint['type'], 'coincident' | 'midpoint'>;
};

/** Lines that go through a point, to start at a right angle from them. */
export function findLinesAt(
  shapes: SketchShape[],
  point: Point2,
): SketchEntity[] {
  return getEdges(shapes).filter(
    (edge) =>
      getEntityType(shapes, edge) === 'line' &&
      getDistanceTo(shapes, edge, point) < GAP_MAX,
  );
}

/** What a point is on: another point first, then the middle of a line, then an edge. */
export function findLink(
  shapes: SketchShape[],
  point: Point2,
): Link | undefined {
  const points = [...shapes.flatMap(getEntities), ORIGIN].filter(
    ({ kind }) => kind === 'point',
  );
  const samePoint = points.find(
    (entity) => getDistance(getPosition(shapes, entity), point) < GAP_MAX,
  );

  if (samePoint) {
    return { entity: samePoint, type: 'coincident' };
  }
  const edges = getEdges(shapes).filter(
    (edge) => getDistanceTo(shapes, edge, point) < GAP_MAX,
  );
  const halvedLine = edges.find(
    (edge) =>
      getEntityType(shapes, edge) === 'line' &&
      getDistance(getMiddle(...getEnds(shapes, edge)), point) < GAP_MAX,
  );

  if (halvedLine) {
    return { entity: halvedLine, type: 'midpoint' };
  }
  return edges.length > 0
    ? { entity: edges[0], type: 'coincident' }
    : undefined;
}

export function isPerpendicularTo(
  shapes: SketchShape[],
  line: SketchEntity,
  [x, y]: Point2,
): boolean {
  const [dx, dy] = getDirection(shapes, line);

  return (
    Math.abs(x * dx + y * dy) <
    COSINE_MAX * Math.hypot(x, y) * Math.hypot(dx, dy)
  );
}

/** The ones that something can be linked to: not the frame of a picture, nor a spline. */
function getEdges(shapes: SketchShape[]): SketchEntity[] {
  return shapes.flatMap((shape, index) =>
    ['picture', 'spline'].includes(shape.type)
      ? []
      : getEntities(shape, index).filter(({ kind }) => kind === 'edge'),
  );
}
