import { type DrawingTool } from '../../../store/useCADStore';
import {
  type Point2,
  type SketchShape,
  type SketchSize,
} from '../../../types/Feature';
import { getArc, getArcHeight, getArcPoint } from '../../../utils/arc';
import {
  getDistance,
  getEntityType,
  getMiddle,
  getOutline,
  isSamePoint,
} from '../../../utils/sketchEntities';
import { containsPoint, getArea } from '../../../utils/sketchSides';
import { getTurn, isAngle, isFillet } from '../../../utils/sketchSizes';
import { canClose } from '../../../utils/spline';
import { type TracedPicture } from '../../../utils/tracePicture/tracePicture';

/** Two points only make a line. */
const SPLINE_COUNT_MIN = 3;

export type SketchLabel = { offset: Point2; point: Point2; text: string };

/** Shape drawn by clicking some points, the last one following the pointer. */
export function createShape(
  type: DrawingTool,
  points: Point2[],
  picture?: TracedPicture,
): SketchShape | undefined {
  const [start, end, through] = points as [Point2, Point2, Point2?];

  if (points.length < 2) {
    return;
  }
  switch (type) {
    case 'arc': {
      const height = through && getArcHeight([start, end], through);
      return height ? { height, points: [start, end], type } : undefined;
    }
    case 'circle': {
      const diameter = round(2 * getDistance(start, end));
      return diameter > 0
        ? { diameter, type, x: start[0], y: start[1] }
        : undefined;
    }
    case 'line':
      return getDistance(start, end) > 0
        ? { points: [start, end], type }
        : undefined;
    case 'picture': {
      if (!picture) {
        return;
      }
      // As large as the pointer allows, from the first corner
      const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
      const width = round(Math.max(Math.abs(dx), Math.abs(dy) / picture.ratio));
      const x = round(dx < 0 ? start[0] - width : start[0]);
      const y = round(dy < 0 ? start[1] - width * picture.ratio : start[1]);

      return width > 0
        ? {
            ...picture,
            points: [
              [x, y],
              [round(x + width), y],
            ],
            type,
          }
        : undefined;
    }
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
    case 'spline': {
      // The pointer stays on the last point after a click
      const splinePoints = points.filter(
        (point, index) => index === 0 || !isSamePoint(point, points[index - 1]),
      );

      if (splinePoints.length < SPLINE_COUNT_MIN) {
        return;
      }
      return canClose(splinePoints.slice(1)) &&
        isSamePoint(splinePoints[0], splinePoints.at(-1)!)
        ? { isClosed: true, points: splinePoints.slice(0, -1), type }
        : { points: splinePoints, type };
    }
  }
}

/** The smallest closed shape around a point, as the other ones are around it too. */
export function findShapeAt(shapes: SketchShape[], point: Point2): number {
  return (
    shapes
      .map((shape, index) => ({ index, shape }))
      .filter(
        ({ shape }) =>
          isClosed(shape) &&
          (!shape.source || shape.isDrawn) &&
          containsPoint(shape, point),
      )
      .sort((a, b) => getArea(a.shape) - getArea(b.shape))
      .at(0)?.index ?? -1
  );
}

export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function formatSize(size: SketchSize, shapes: SketchShape[]): string {
  const value = formatNumber(size.value);

  if (isAngle(size)) {
    return `${value}°`;
  }
  const [entity] = size.entities;

  if (isFillet(size) || shapes[entity.shape]?.type === 'arc') {
    return size.entities.length === 1 || isFillet(size) ? `R ${value}` : value;
  }
  return size.entities.length === 1 &&
    getEntityType(shapes, entity) === 'circle'
    ? `⌀ ${value}`
    : value;
}

/** Dimensions to display next to a shape. */
export function getLabels(shape: SketchShape): SketchLabel[] {
  switch (shape.type) {
    case 'arc': {
      const arc = getArc(shape.points, shape.height);

      return [
        {
          offset: [0, -14],
          point: getArcPoint(arc, 0.5),
          text: `R ${formatNumber(arc.radius)}`,
        },
      ];
    }
    case 'circle':
      return [
        {
          offset: [0, -14],
          point: [shape.x, shape.y + shape.diameter / 2],
          text: `⌀ ${formatNumber(shape.diameter)}`,
        },
      ];
    case 'line': {
      const [start, end] = shape.points;
      const angle = getTurn([1, 0], [end[0] - start[0], end[1] - start[1]]);

      return [
        {
          offset: [0, -14],
          point: getMiddle(start, end),
          text: `${formatNumber(getDistance(start, end))} · ${formatNumber(Math.abs(angle))}°`,
        },
      ];
    }
    case 'picture': {
      const corners = getOutline(shape);

      return [
        {
          offset: [0, 14],
          point: getMiddle(corners[0], corners[1]),
          text: formatNumber(getDistance(corners[0], corners[1])),
        },
        {
          offset: [22, 0],
          point: getMiddle(corners[1], corners[2]),
          text: formatNumber(getDistance(corners[1], corners[2])),
        },
      ];
    }
    case 'polyline':
      return shape.points.map((point, index) => {
        const previous = shape.points.at(index - 1) as Point2;

        return {
          offset: [0, -14],
          point: getMiddle(point, previous),
          text: formatNumber(getDistance(point, previous)),
        };
      });
    case 'rectangle':
      return [
        {
          offset: [0, 14],
          point: [shape.x, shape.y - shape.height / 2],
          text: formatNumber(shape.width),
        },
        {
          offset: [22, 0],
          point: [shape.x + shape.width / 2, shape.y],
          text: formatNumber(shape.height),
        },
      ];
    case 'spline':
      return [];
  }
}

/**
 * Snaps to one of the points when it is close, otherwise to the horizontal and
 * the vertical of the previous point, otherwise to the grid.
 */
export function snap(
  point: Point2,
  targets: Point2[],
  gridStep: number,
  tolerance: number,
  previous?: Point2,
): Point2 {
  return (
    targets.find((target) => getDistance(target, point) < tolerance) ??
    (point.map((value, axis) =>
      previous && Math.abs(value - previous[axis]) < tolerance
        ? previous[axis]
        : snapToGrid(value, gridStep),
    ) as Point2)
  );
}

export function snapToGrid(value: number, gridStep: number): number {
  return round(Math.round(value / gridStep) * gridStep);
}

function isClosed(shape: SketchShape): boolean {
  return shape.type === 'spline'
    ? shape.isClosed === true
    : shape.type !== 'arc' && shape.type !== 'line';
}

/** Removes the floating-point noise. */
function round(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}
