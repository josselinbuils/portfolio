import {
  type ExtrusionEnd,
  type ExtrusionExtent,
  type Point3,
} from '@/apps/CADEditor/types/Feature';

import {
  type FusionExtent,
  type FusionExtentEntity,
} from '../types/FusionTimeline';
import { findCorner, findFace } from './bodyParts';
import { type Conversion } from './Conversion';
import { getOffsetFrom, isParallel, tidy, toLength, toPoint } from './geometry';

/** The distance does not matter, only its sign. */
const THROUGH_ALL_DISTANCE = 10;

/** The distance is along the normal, even on the second side of an extrusion, which goes the other way. */
export function convertExtent(
  conversion: Conversion,
  extent: FusionExtent,
  start: Point3,
  normal: Point3,
  side: -1 | 1,
): ExtrusionExtent {
  switch (extent.type) {
    case 'DistanceExtentDefinition':
      return { distance: side * toLength(extent.distance), throughAll: false };
    case 'ThroughAllExtentDefinition':
      return {
        distance: (extent.isPositiveDirection ? 1 : -1) * THROUGH_ALL_DISTANCE,
        throughAll: true,
      };
    case 'ToEntityExtentDefinition': {
      const { entity } = extent;
      const height = getOffsetFrom(getPosition(entity), start, normal);
      const direction = Math.sign(height) || side;
      const offset = toLength(extent.offset);
      const ref = findEnd(conversion, entity);

      if (ref) {
        return {
          // Only its sign matters
          distance: Number(height.toFixed(2)) || side,
          end: { offset, ref },
          throughAll: false,
        };
      }
      if (!isLevel(entity, normal)) {
        throw new Error('the face where it stops was not found');
      }
      // Does not follow the body, but gives the same shape
      return {
        distance: tidy(height + direction * offset),
        throughAll: false,
      };
    }
    default:
      throw new Error(`${extent.type} is not converted`);
  }
}

export function getPosition(entity: FusionExtentEntity): Point3 {
  switch (entity.type) {
    case 'BRepFace':
      return toPoint(entity.centroid);
    case 'BRepVertex':
      return toPoint(entity.geometry);
    case 'ConstructionPlane':
      return toPoint(entity.geometry.origin);
  }
}

function findEnd(
  conversion: Conversion,
  entity: FusionExtentEntity,
): ExtrusionEnd['ref'] {
  if (entity.type === 'BRepVertex') {
    return findCorner(conversion, entity);
  }
  const face =
    entity.type === 'BRepFace' ? findFace(conversion, entity) : undefined;

  return face && { ...face, kind: 'face' };
}

/** Whether the whole profile stops at the same distance. */
function isLevel(entity: FusionExtentEntity, normal: Point3): boolean {
  switch (entity.type) {
    case 'BRepFace':
      return (
        entity.geometry.type === 'Plane' &&
        entity.normal !== null &&
        isParallel(entity.normal, normal)
      );
    case 'BRepVertex':
      return true;
    case 'ConstructionPlane':
      return isParallel(entity.geometry.normal, normal);
  }
}
