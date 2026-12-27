import { meshShape } from '@/apps/CADEditor/kernel/helpers/meshShape';
import {
  type BasePlane,
  type FaceRef,
  type FeatureOf,
  type Point3,
} from '@/apps/CADEditor/types/Feature';
import { type Plane } from '@/apps/CADEditor/types/Model';
import { createPlane } from '@/apps/CADEditor/utils/plane';

import { type FusionFace } from '../types/FusionTimeline';
import { findFlatFace } from './bodyParts';
import { type Conversion } from './Conversion';
import { getOffsetFrom, isParallel, tidy } from './geometry';

/** Where a sketch is drawn, and the plane it gives. */
export type SketchPlane = Pick<FeatureOf<'sketch'>, 'offset' | 'plane'> & {
  support: Plane;
};

const BASE_PLANES: BasePlane[] = ['XY', 'XZ', 'YZ'];

/** The plane that goes through a point: on a face, or parallel to a base plane or to any other face. */
export function locatePlane(
  conversion: Conversion,
  normal: Point3,
  point: Point3,
  face?: FusionFace,
): SketchPlane {
  const plane =
    (face && findFlatFace(conversion, face)) ??
    BASE_PLANES.find((name) => isParallel(createPlane(name).normal, normal)) ??
    findParallelFace(conversion, normal, point);

  if (!plane) {
    throw new Error('there is no face to draw a slanted sketch on');
  }
  const { normal: planeNormal, origin } = createPlane(plane);
  const gap = getOffsetFrom(point, origin, planeNormal);
  // The position of a face is less precise than the one of a base plane
  const offset = tidy(typeof plane === 'string' ? gap : Number(gap.toFixed(4)));

  return { offset, plane, support: createPlane(plane, offset) };
}

function findParallelFace(
  { state }: Conversion,
  normal: Point3,
  point: Point3,
): FaceRef | undefined {
  return [...state.bodies]
    .flatMap(([bodyId, shape]) => {
      const { faces } = meshShape(shape);

      return faces.flatMap((face, index): FaceRef[] =>
        face.normal && isParallel(face.normal, normal)
          ? [
              {
                bodyId,
                center: face.center,
                count: faces.length,
                index,
                normal: face.normal,
              },
            ]
          : [],
      );
    })
    .sort(
      (a, b) =>
        Math.abs(getOffsetFrom(point, a.center, normal)) -
        Math.abs(getOffsetFrom(point, b.center, normal)),
    )
    .at(0);
}
