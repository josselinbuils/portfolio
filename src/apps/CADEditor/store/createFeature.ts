import { createGUID } from '@/platform/utils/createGUID';

import { FEATURE_LABELS } from '../constants';
import {
  type Feature,
  type FeatureOf,
  type FeatureType,
  type SeatRef,
  type SketchProfile,
  type SolidResult,
} from '../types/Feature';
import { type Body } from '../types/Model';
import { type Selection } from '../types/Selection';
import {
  createEdgeRefs,
  createFaceRef,
  createSeatRef,
} from '../utils/topologyRefs';

const POSITION = { x: 0, y: 0, z: 0 };

/** The others come from a file or from older documents. */
export type StartableType = Exclude<
  FeatureType,
  'box' | 'cylinder' | 'import' | 'sphere'
>;

type Context = {
  bodies: Body[];
  features: Feature[];
  selection: Selection[];
};

/** What is picked on the first body replaces what it is held by. */
export function addSeat(
  feature: FeatureOf<'assemble'>,
  seat: SeatRef,
): FeatureOf<'assemble'> {
  const { from = seat } = feature;

  return { ...feature, [seat.bodyId === from.bodyId ? 'from' : 'to']: seat };
}

/** Prepares a feature from what is selected. Throws what the user has to do first. */
export function createFeature(
  type: Exclude<StartableType, 'sketch'>,
  { bodies, features, selection }: Context,
): Feature {
  const base = { id: createGUID(), name: getFeatureName(type, features) };
  const bodyItems = selection.filter((item) => item.kind !== 'profile');
  const profileItems = selection.filter((item) => item.kind === 'profile');
  const selectedBodyIds = [...new Set(bodyItems.map(({ bodyId }) => bodyId))];
  const bodyId = selectedBodyIds.at(0) ?? bodies.at(-1)?.id ?? '';
  const newBody: SolidResult = { operation: 'new', targetId: bodyId };

  switch (type) {
    case 'assemble':
      requireBodies(bodies, 2);
      return bodyItems
        .flatMap((item) => createSeatRef(item, bodies) ?? [])
        .reduce(addSeat, {
          ...base,
          angle: 0,
          distance: 0,
          isFlipped: false,
          type,
        });

    case 'chamfer':
    case 'fillet':
      requireBodies(bodies, 1);
      return {
        ...base,
        edges: createEdgeRefs(bodyItems, bodies),
        size: 2,
        type,
      };

    case 'combine': {
      requireBodies(bodies, 2);
      const [targetId, toolId] = new Set([
        ...selectedBodyIds,
        ...bodies.map(({ id }) => id),
      ]);
      return { ...base, operation: 'join', targetId, toolId, type };
    }

    case 'extrude':
    case 'revolve': {
      const face = selection
        .map((item) => createFaceRef(item, bodies))
        .find((ref) => ref !== undefined);

      if (face && type === 'extrude') {
        return {
          ...base,
          distance: 10,
          face,
          operation: 'join',
          sketchId: '',
          targetId: face.bodyId,
          throughAll: false,
          type,
        };
      }
      const sketches = features.filter((feature) => feature.type === 'sketch');
      const isUsed = (id: string) =>
        features.some(
          (feature) => 'sketchId' in feature && feature.sketchId === id,
        );
      const pickedId = profileItems.at(0)?.sketchId;
      const sketch =
        sketches.find(({ id }) => id === pickedId) ??
        sketches.findLast(({ id }) => !isUsed(id)) ??
        sketches.at(-1);

      if (!sketch) {
        throw new Error(
          type === 'extrude'
            ? 'Draw a sketch or select a flat face first.'
            : 'Draw a sketch first.',
        );
      }
      const profiles = profileItems
        .filter(({ sketchId }) => sketchId === sketch.id)
        .map(({ index }) => index);
      const result: SketchProfile & SolidResult = {
        ...(typeof sketch.plane === 'string'
          ? newBody
          : { operation: 'join', targetId: sketch.plane.bodyId }),
        ...(profiles.length > 0 && { profiles }),
        sketchId: sketch.id,
      };

      return type === 'extrude'
        ? { ...base, ...result, distance: 10, throughAll: false, type }
        : { ...base, ...result, angle: 360, type };
    }

    case 'move':
      requireBodies(bodies, 1);
      return {
        ...base,
        ...POSITION,
        bodyId,
        rotationX: 0,
        rotationY: 0,
        rotationZ: 0,
        type,
      };
  }
}

export function getFeatureName(type: FeatureType, features: Feature[]): string {
  const label = FEATURE_LABELS[type];
  const numbers = features.map(({ name }) =>
    name.startsWith(`${label} `) ? Number(name.slice(label.length)) || 0 : 0,
  );
  return `${label} ${Math.max(0, ...numbers) + 1}`;
}

function requireBodies(bodies: Body[], count: number): void {
  if (bodies.length < count) {
    throw new Error(
      count > 1 ? 'Two bodies are needed.' : 'Create a body first.',
    );
  }
}
