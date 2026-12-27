import { type FusionStepOf } from '../types/FusionTimeline';
import { findFace } from './bodyParts';
import { type Conversion } from './Conversion';

type DeleteFaceStep = FusionStepOf<'DeleteFaceFeature'>;

/**
 * Fusion can delete the faces of a chain one after the other. CADEditor needs
 * the ones around to be flat or round, so more steps are done at once until it
 * works.
 */
export async function convertDeleteFace(
  conversion: Conversion,
  step: DeleteFaceStep,
): Promise<void> {
  if (conversion.doneSteps.has(step)) {
    return;
  }
  const nextSteps = getNextSteps(conversion, step);
  let firstError: unknown;

  for (const count of nextSteps.keys()) {
    const steps = nextSteps.slice(0, count + 1);

    try {
      await deleteFaces(conversion, steps);
      steps.forEach((doneStep) => conversion.doneSteps.add(doneStep));
      return;
    } catch (error) {
      firstError ??= error;
    }
  }
  throw firstError;
}

async function deleteFaces(
  conversion: Conversion,
  steps: DeleteFaceStep[],
): Promise<void> {
  const faces = steps
    .flatMap(({ inputs }) => inputs.deletedFaces)
    .map((face) => {
      conversion.getBody(face.body.name);
      const ref = findFace(conversion, face);

      if (!ref) {
        throw new Error('a face to delete was not found');
      }
      return ref;
    });

  await conversion.add({ faces, type: 'deleteFace' });
}

/** The step and the ones that follow it without anything in between. */
function getNextSteps(
  { timeline }: Conversion,
  step: DeleteFaceStep,
): DeleteFaceStep[] {
  const steps = timeline.slice(timeline.indexOf(step));
  const end = steps.findIndex(({ type }) => type !== 'DeleteFaceFeature');

  return steps.slice(0, end < 0 ? undefined : end) as DeleteFaceStep[];
}
