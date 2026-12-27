import { type Point2, type SketchShape } from '@/apps/CADEditor/types/Feature';
import { getDistance } from '@/apps/CADEditor/utils/sketchEntities';

/** Between the ends of two edges that touch each other, in millimetres. */
const GAP_MAX = 1e-5;
/** What the rounding of the points can add. */
const ROUNDING = 2e-8;

/**
 * The edges of a body can meet with a tiny gap, that the kernel would turn into
 * a sheet without thickness: the shape after it is then drawn, from the end of
 * the previous one, instead of following its edge.
 */
export function closeGaps(shapes: SketchShape[]): SketchShape[] {
  const ends: Point2[] = [];

  return shapes.map((shape) => {
    if (!shape.source || !('points' in shape)) {
      return shape;
    }
    const points = shape.points.map(
      (point) => ends.find((end) => isGap(getDistance(end, point))) ?? point,
    );
    const { isDrawn: _isDrawn, source: _source, ...drawnShape } = shape;
    ends.push(...points);

    return points.every((point, index) => point === shape.points[index])
      ? shape
      : { ...drawnShape, points };
  });
}

function isGap(distance: number): boolean {
  return distance > ROUNDING && distance < GAP_MAX;
}
