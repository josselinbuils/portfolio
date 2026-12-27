import {
  type FeatureOf,
  type SketchProfile,
  type SolidResult,
} from '@/apps/CADEditor/types/Feature';

import { type FusionStepOf } from '../types/FusionTimeline';
import { type Conversion } from './Conversion';
import {
  convertProfiles,
  groupProfiles,
  type SweptProfile,
} from './sweptProfiles';

/** What does not depend on the profiles nor on the bodies. */
type Sweep = SweepOf<'extrude'> | SweepOf<'revolve'>;

type SweepOf<Type extends 'extrude' | 'revolve'> = Omit<
  FeatureOf<Type>,
  'face' | 'id' | 'name' | keyof SketchProfile | keyof SolidResult
>;

type SweepStep = FusionStepOf<'ExtrudeFeature' | 'RevolveFeature'>;

const OPERATIONS: Partial<Record<string, SolidResult['operation']>> = {
  CutFeatureOperation: 'cut',
  IntersectFeatureOperation: 'intersect',
  JoinFeatureOperation: 'join',
  NewBodyFeatureOperation: 'new',
};

/** Adds an extrusion or a revolution, or several ones when CADEditor cannot do it at once. */
export async function addSolids(
  conversion: Conversion,
  step: SweepStep,
  createSweep: (swept: SweptProfile) => Promise<Sweep> | Sweep,
): Promise<void> {
  const { bodies, inputs } = step;
  const operation = convertOperation(inputs.operation);
  const isAdding = operation === 'join' || operation === 'new';
  const groups = groupProfiles(
    conversion,
    inputs.profile,
    (isAdding && bodies) || [],
  );

  await conversion.tryEach(
    step,
    groups.map((group) => async () => {
      const swept = convertProfiles(conversion, group);
      const result = convertResult(conversion, step, group.bodyName);
      const id = await conversion.add({
        ...(await createSweep(swept)),
        ...result,
        ...swept.fields,
      });
      nameBodies(conversion, step, result, group.bodyName, id);
    }),
  );
}

export function convertOperation(operation: string): SolidResult['operation'] {
  const converted = OPERATIONS[operation];

  if (!converted) {
    throw new Error(`${operation} is not converted`);
  }
  return converted;
}

/** What becomes of the solid, on all the bodies of the step or only on the given one. */
export function convertResult(
  conversion: Conversion,
  {
    bodies,
    inputs,
  }: Pick<SweepStep, 'bodies'> & {
    inputs: Pick<SweepStep['inputs'], 'operation' | 'participantBodies'>;
  },
  bodyName?: string,
): SolidResult {
  const operation = convertOperation(inputs.operation);

  if (operation === 'new') {
    return { operation, targetId: '' };
  }
  const names =
    bodyName === undefined
      ? inputs.participantBodies.map(({ name }) => name)
      : [bodyName];
  // A join leaves a single body, which keeps its name
  const keptName = names.find((name) =>
    bodies?.some((body) => body.name === name),
  );
  const [targetId, ...otherTargetIds] = new Set(
    [...(keptName ? [keptName] : []), ...names].map(
      (name) => conversion.getBody(name).id,
    ),
  );

  if (!targetId) {
    throw new Error('it does not change any body in Fusion');
  }
  return {
    operation,
    ...(otherTargetIds.length > 0 && { otherTargetIds }),
    targetId,
  };
}

/** Remembers the new body, or that the ones that are joined are a single one. */
function nameBodies(
  { bodyIds }: Conversion,
  { bodies, inputs }: SweepStep,
  { operation, targetId }: SolidResult,
  bodyName: string | undefined,
  id: string,
): void {
  const ownName = bodyName ?? bodies?.at(0)?.name;

  if (operation === 'new' && ownName) {
    bodyIds.set(ownName, id);
  } else if (operation === 'join' && bodyName === undefined) {
    inputs.participantBodies.forEach(({ name }) => bodyIds.set(name, targetId));
  }
}
