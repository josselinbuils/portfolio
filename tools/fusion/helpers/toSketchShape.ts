import {
  type Point2,
  type Point3,
  type SketchShape,
} from '@/apps/CADEditor/types/Feature';
import { type Plane } from '@/apps/CADEditor/types/Model';
import { getArcHeight } from '@/apps/CADEditor/utils/arc';
import { projectPoints } from '@/apps/CADEditor/utils/projectEdge';

import { type FusionCurve } from '../types/FusionTimeline';
import { sampleCurve, tidy, tidyPoint, toLength } from './geometry';

/** From the space of a sketch in Fusion, which is in centimetres. */
export type SketchSpace = {
  support: Plane;
  toPlane: (point: Point3) => Point2;
  toWorld: (point: Point3) => Point3;
};

const PRECISION = 1e8;
/** Enough to compare a spline with the curve it replaces. */
const SPLINE_SEGMENTS = 256;

/** Undefined when it is only a point, or a curve that CADEditor cannot draw. */
export function toSketchShape(
  curve: FusionCurve,
  /** Points of a spline. */
  fitPoints: Point3[],
  { support, toPlane, toWorld }: SketchSpace,
): SketchShape | undefined {
  switch (curve.type) {
    case 'Arc3D': {
      const [start, middle, end] = sampleCurve(curve, 2).map((point) =>
        tidyPoint(toPlane(point)),
      );
      const points = [start, end];
      const height = getArcHeight(points, middle);

      return height === undefined
        ? { points, type: 'line' }
        : { height: tidy(height), points, type: 'arc' };
    }
    case 'Circle3D': {
      const [x, y] = tidyPoint(toPlane(curve.center));
      const diameter = toLength({ value: 2 * curve.radius });

      return { diameter, type: 'circle', x, y };
    }
    case 'Line3D':
      return {
        points: [curve.startPoint, curve.endPoint].map((point) =>
          tidyPoint(toPlane(point)),
        ),
        type: 'line',
      };
    default:
      // Goes through the same points as in Fusion when that is close enough
      return projectPoints(
        {
          knots: fitPoints.map(toWorld),
          points: sampleCurve(curve, SPLINE_SEGMENTS).map(toWorld),
        },
        support,
        PRECISION,
      );
  }
}
