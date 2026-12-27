import { type Point2, type Point3 } from '@/apps/CADEditor/types/Feature';
import { add, cross, dot, subtract } from '@/apps/CADEditor/utils/plane';

import {
  type FusionCurve,
  type FusionParameter,
} from '../types/FusionTimeline';

/** Fusion counts in centimetres. */
const SCALE = 10;
/** Of the noise of Fusion, in millimetres. */
const NOISE = 1e-6;

export function getDistance3D(a: Point3, b: Point3): number {
  return Math.hypot(...subtract(a, b));
}

export function getOffsetFrom(
  point: Point3,
  origin: Point3,
  normal: Point3,
): number {
  return dot(subtract(point, origin), normal);
}

export function isParallel(a: Point3, b: Point3): boolean {
  return Math.hypot(...cross(a, b)) < 1e-6;
}

/** Points that are evenly spread on a curve, in the units of Fusion. */
export function sampleCurve(
  curve: FusionCurve,
  segmentCount: number,
): Point3[] {
  return Array.from({ length: segmentCount + 1 }, (_, index) =>
    getCurvePoint(curve, index / segmentCount),
  );
}

/** Without the noise of Fusion, nor negative zeros. */
export function tidy(value: number): number {
  const rounded = Math.round(value * 1e4) / 1e4;
  const isNoisy = Math.abs(value - rounded) < NOISE;

  return (isNoisy ? rounded : Math.round(value * 1e8) / 1e8) + 0;
}

export function tidyPoint([x, y]: Point2): Point2 {
  return [tidy(x), tidy(y)];
}

export function toArea(area: number): number {
  return area * SCALE ** 2;
}

export function toDegrees(radians: number): number {
  return Math.round((radians * 180e6) / Math.PI) / 1e6 + 0;
}

export function toLength(
  parameter: FusionParameter | null | undefined,
): number {
  return tidy((parameter?.value ?? 0) * SCALE);
}

export function toPoint(point: Point3): Point3 {
  return point.map((value) => value * SCALE) as Point3;
}

/** The ratio goes from 0 to 1. */
function getCurvePoint(curve: FusionCurve, ratio: number): Point3 {
  switch (curve.type) {
    case 'Arc3D': {
      const { center, endAngle, normal, radius, referenceVector, startAngle } =
        curve;

      return getEllipsePoint(
        center,
        [referenceVector, radius],
        [cross(normal, referenceVector), radius],
        startAngle + ratio * (endAngle - startAngle),
      );
    }
    case 'Circle3D': {
      const { center, normal, radius } = curve;
      const x: Point3 = Math.abs(normal[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
      const side = cross(normal, x);
      const y = add([0, 0, 0], side, 1 / Math.hypot(...side));

      return getEllipsePoint(
        center,
        [cross(y, normal), radius],
        [y, radius],
        ratio * 2 * Math.PI,
      );
    }
    case 'Ellipse3D':
    case 'EllipticalArc3D': {
      const { center, majorAxis, majorRadius, minorRadius, normal } = curve;
      const [start, end] =
        curve.type === 'Ellipse3D'
          ? [0, 2 * Math.PI]
          : [curve.startAngle, curve.endAngle];

      return getEllipsePoint(
        center,
        [majorAxis, majorRadius],
        [cross(normal, majorAxis), minorRadius],
        start + ratio * (end - start),
      );
    }
    case 'Line3D': {
      const { endPoint, startPoint } = curve;

      return add(startPoint, subtract(endPoint, startPoint), ratio);
    }
    case 'NurbsCurve3D':
      return getSplinePoint(curve, ratio);
  }
}

function getEllipsePoint(
  center: Point3,
  [x, width]: [Point3, number],
  [y, height]: [Point3, number],
  angle: number,
): Point3 {
  return add(
    add(center, x, width * Math.cos(angle)),
    y,
    height * Math.sin(angle),
  );
}

/** De Boor's algorithm. */
function getSplinePoint(
  {
    controlPoints,
    degree,
    knots,
    weights,
  }: Extract<FusionCurve, { type: 'NurbsCurve3D' }>,
  ratio: number,
): Point3 {
  const [first, last] = [knots[degree], knots[controlPoints.length]];
  const parameter = first + ratio * (last - first);
  const span = Math.max(
    degree,
    knots.findLastIndex(
      (knot, index) => knot <= parameter && index < controlPoints.length,
    ),
  );
  const blend = (level: number, index: number): number[] => {
    if (level === 0) {
      const weight = weights?.[index] ?? 1;

      return [...controlPoints[index].map((value) => value * weight), weight];
    }
    const start = knots[index];
    const share =
      (parameter - start) / (knots[index + degree - level + 1] - start);
    const [before, after] = [index - 1, index].map((position) =>
      blend(level - 1, position),
    );
    return after.map(
      (value, axis) => share * value + (1 - share) * before[axis],
    );
  };
  const [x, y, z, weight] = blend(degree, span);

  return [x / weight, y / weight, z / weight];
}
