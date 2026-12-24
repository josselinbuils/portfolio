import { type Point2, type SketchShape } from '../../../types/Feature';
import {
  getNestingDepths,
  getOutline,
  isInside,
} from '../../../utils/sketchProfile';

export type SketchLabel = { offset: Point2; point: Point2; text: string };

/** Shape drawn by clicking some points, the last one following the pointer. */
export function createShape(
  type: SketchShape['type'],
  points: Point2[],
): SketchShape | undefined {
  const [start, end] = points;

  if (points.length < 2) {
    return;
  }
  switch (type) {
    case 'circle': {
      const diameter = round(2 * getDistance(start, end));
      return diameter > 0
        ? { diameter, type, x: start[0], y: start[1] }
        : undefined;
    }
    case 'polyline':
      return { points, type };
    case 'rectangle': {
      const height = round(Math.abs(end[1] - start[1]));
      const width = round(Math.abs(end[0] - start[0]));

      return height > 0 && width > 0
        ? {
            height,
            type,
            width,
            x: round((start[0] + end[0]) / 2),
            y: round((start[1] + end[1]) / 2),
          }
        : undefined;
    }
  }
}

export function findShapeAt(shapes: SketchShape[], point: Point2): number {
  const depths = getNestingDepths(shapes);

  return shapes.reduce(
    (found, shape, index) =>
      isInside(point, getOutline(shape)) &&
      (found < 0 || depths[index] > depths[found])
        ? index
        : found,
    -1,
  );
}

export function getDistance(a: Point2, b: Point2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Dimensions to display next to a shape. */
export function getLabels(shape: SketchShape): SketchLabel[] {
  switch (shape.type) {
    case 'circle':
      return [
        {
          offset: [0, -14],
          point: [shape.x, shape.y + shape.diameter / 2],
          text: `⌀ ${format(shape.diameter)}`,
        },
      ];
    case 'polyline':
      return shape.points.slice(1).map((point, index) => {
        const previous = shape.points[index];
        return {
          offset: [0, -14],
          point: [(point[0] + previous[0]) / 2, (point[1] + previous[1]) / 2],
          text: format(getDistance(point, previous)),
        };
      });
    case 'rectangle':
      return [
        {
          offset: [0, 14],
          point: [shape.x, shape.y - shape.height / 2],
          text: format(shape.width),
        },
        {
          offset: [22, 0],
          point: [shape.x + shape.width / 2, shape.y],
          text: format(shape.height),
        },
      ];
  }
}

/** Snaps to the points of the shapes when they are close, otherwise to the grid. */
export function snap(
  point: Point2,
  shapes: SketchShape[],
  gridStep: number,
  tolerance: number,
): Point2 {
  const targets = shapes.flatMap((shape): Point2[] =>
    shape.type === 'polyline'
      ? shape.points
      : [
          [shape.x, shape.y],
          ...(shape.type === 'rectangle' ? getOutline(shape) : []),
        ],
  );
  return (
    targets.find((target) => getDistance(target, point) < tolerance) ??
    (point.map((value) =>
      round(Math.round(value / gridStep) * gridStep),
    ) as Point2)
  );
}

function format(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** Removes the floating-point noise. */
function round(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}
