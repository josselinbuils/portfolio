import { createGUID } from '@/platform/utils/createGUID';

import { FEATURE_LABELS } from '../constants';
import {
  type Feature,
  type FeatureType,
  type SolidResult,
} from '../types/Feature';
import { type Body } from '../types/Model';
import { type Selection } from '../types/Selection';
import { createEdgeRef } from '../utils/topologyRefs';

const POSITION = { x: 0, y: 0, z: 0 };

type Context = {
  bodies: Body[];
  features: Feature[];
  selection: Selection[];
};

/** Prepares a feature from what is selected. Throws what the user has to do first. */
export function createFeature(
  type: Exclude<FeatureType, 'import' | 'sketch'>,
  { bodies, features, selection }: Context,
): Feature {
  const base = { id: createGUID(), name: getFeatureName(type, features) };
  const selectedBodyIds = [...new Set(selection.map(({ bodyId }) => bodyId))];
  const bodyId = selectedBodyIds.at(0) ?? bodies.at(-1)?.id ?? '';
  const newBody: SolidResult = { operation: 'new', targetId: bodyId };

  switch (type) {
    case 'box':
      return {
        ...base,
        ...newBody,
        ...POSITION,
        depth: 40,
        height: 20,
        type,
        width: 40,
      };

    case 'chamfer':
    case 'fillet':
      requireBodies(bodies, 1);
      return {
        ...base,
        edges: selection.flatMap((item) => createEdgeRef(item, bodies) ?? []),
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

    case 'cylinder':
      return {
        ...base,
        ...newBody,
        ...POSITION,
        diameter: 20,
        height: 40,
        type,
      };

    case 'extrude':
    case 'revolve': {
      const sketches = features.filter((feature) => feature.type === 'sketch');
      const isUsed = (id: string) =>
        features.some(
          (feature) => 'sketchId' in feature && feature.sketchId === id,
        );
      const sketch =
        sketches.findLast(({ id }) => !isUsed(id)) ?? sketches.at(-1);

      if (!sketch) {
        throw new Error('Draw a sketch first.');
      }
      const result: SolidResult & { sketchId: string } =
        typeof sketch.plane === 'string'
          ? { ...newBody, sketchId: sketch.id }
          : {
              operation: 'join',
              sketchId: sketch.id,
              targetId: sketch.plane.bodyId,
            };

      return type === 'extrude'
        ? { ...base, ...result, distance: 10, throughAll: false, type }
        : { ...base, ...result, angle: 360, axis: 'vertical', type };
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

    case 'sphere':
      return { ...base, ...newBody, ...POSITION, diameter: 30, type };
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
      count > 1
        ? 'Two bodies are needed to combine them.'
        : 'Create a body first.',
    );
  }
}
