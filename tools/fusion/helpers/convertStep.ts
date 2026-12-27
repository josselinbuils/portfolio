import { type FusionStep } from '../types/FusionTimeline';
import { type Conversion } from './Conversion';
import { convertCopy, convertMirror, convertMove } from './convertBodies';
import { convertDeleteFace } from './convertDeleteFace';
import { convertExtrude } from './convertExtrude';
import { convertHole } from './convertHole';
import { convertRevolve } from './convertRevolve';
import { convertRounding } from './convertRounding';
import { convertSketch } from './convertSketch';
import { convertSplit } from './convertSplit';

/** Why some of the steps have nothing in the CAD app. */
const REASONS: Partial<Record<string, string>> = {
  Canvas: 'it is a picture to draw over',
  ConstructionPlane: 'what uses it only needs its position',
  Feature: 'Fusion does not say what it does',
  MeshConvertFeature:
    'the body comes from a mesh, whose triangles are not in the export',
  MeshGenerateFaceGroupsFeature: 'it only prepares a mesh',
};

/** Throws when nothing of the step can be converted. */
export async function convertStep(
  conversion: Conversion,
  step: FusionStep,
): Promise<void> {
  if (step.isSuppressed) {
    throw new Error('it is suppressed in Fusion');
  }
  switch (step.type) {
    case 'ChamferFeature':
    case 'FilletFeature':
      return convertRounding(conversion, step);
    case 'CopyPasteBody':
      return convertCopy(conversion, step);
    case 'DeleteFaceFeature':
      return convertDeleteFace(conversion, step);
    case 'ExtrudeFeature':
      return convertExtrude(conversion, step);
    case 'HoleFeature':
      return convertHole(conversion, step);
    case 'MirrorFeature':
      return convertMirror(conversion, step);
    case 'MoveFeature':
      return convertMove(conversion, step);
    case 'RemoveFeature':
      conversion.bodyIds.delete(step.inputs.itemToRemove.name);
      return;
    case 'RevolveFeature':
      return convertRevolve(conversion, step);
    case 'Sketch':
      return convertSketch(conversion, step);
    case 'SplitBodyFeature':
      return convertSplit(conversion, step);
    case 'ThreadFeature':
      throw new Error('The CAD app has no threads');
    default:
      throw new Error(REASONS[step.type] ?? `${step.type} is not converted`);
  }
}
