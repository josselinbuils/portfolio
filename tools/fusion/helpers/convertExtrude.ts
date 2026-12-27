import {
  type ExtrusionExtent,
  type ExtrusionStart,
  type FeatureOf,
  type Point3,
} from '@/apps/CADEditor/types/Feature';
import { add, dot } from '@/apps/CADEditor/utils/plane';

import { type FusionStepOf } from '../types/FusionTimeline';
import { addSolids } from './addSolids';
import { findFlatFace } from './bodyParts';
import { type Conversion } from './Conversion';
import { convertExtent, getPosition } from './convertExtent';
import { convertLostCut } from './convertLostCut';
import { getOffsetFrom, tidy, toLength } from './geometry';
import { type SweptProfile } from './sweptProfiles';

type ExtrudeStep = FusionStepOf<'ExtrudeFeature'>;

export async function convertExtrude(
  conversion: Conversion,
  step: ExtrudeStep,
): Promise<void> {
  const { isThinExtrude, profile, taperAngleOne, taperAngleTwo } = step.inputs;

  if (isThinExtrude) {
    throw new Error('thin extrusions are not converted');
  }
  if (taperAngleOne?.value || taperAngleTwo?.value) {
    conversion.addNote(step, 'its taper is left out');
  }
  if ([profile ?? []].flat().length === 0) {
    return convertLostCut(conversion, step);
  }
  await addSolids(conversion, step, (swept) => {
    const start = convertStart(conversion, step, swept);

    return {
      ...convertSides(conversion, step, swept, start.position),
      ...(start.shift !== 0 && { start: start.fields }),
      type: 'extrude',
    };
  });
}

function convertSides(
  conversion: Conversion,
  { inputs: { extentOne, extentTwo } }: ExtrudeStep,
  { normal, plane }: SweptProfile,
  start: Point3,
): ExtrusionExtent & Pick<FeatureOf<'extrude'>, 'isSymmetric' | 'otherSide'> {
  if (extentOne.type === 'SymmetricExtentDefinition') {
    const distance = toLength(extentOne.distance);

    return {
      distance: extentOne.isFullLength === false ? 2 * distance : distance,
      isSymmetric: true,
      throughAll: false,
    };
  }
  const extent = convertExtent(conversion, extentOne, start, normal, 1);
  const otherExtent =
    extentTwo && convertExtent(conversion, extentTwo, start, normal, -1);
  // CADEditor may see the profile from the other side
  const direction = Math.sign(dot(normal, plane.normal));

  return {
    ...extent,
    distance: tidy(direction * extent.distance),
    ...(otherExtent && {
      otherSide: {
        ...otherExtent,
        // Positive when it goes the other way than the first side
        distance: tidy(
          -(Math.sign(extent.distance) || 1) * otherExtent.distance,
        ),
      },
    }),
  };
}

function convertStart(
  conversion: Conversion,
  { inputs: { startExtent } }: ExtrudeStep,
  { normal, plane }: SweptProfile,
): { fields: ExtrusionStart; position: Point3; shift: number } {
  const { entity, offset } = startExtent ?? {};
  const direction = Math.sign(dot(normal, plane.normal));
  const gap = entity
    ? getOffsetFrom(getPosition(entity), plane.origin, normal)
    : 0;
  const shift = tidy(gap + toLength(offset));
  const face =
    entity?.type === 'BRepFace' ? findFlatFace(conversion, entity) : undefined;

  return {
    fields: face
      ? { face, from: 'face', offset: tidy(direction * toLength(offset)) }
      : { from: 'profile', offset: tidy(direction * shift) },
    position: add(plane.origin, normal, shift),
    shift,
  };
}
