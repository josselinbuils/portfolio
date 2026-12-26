import { createGUID } from '@/platform/utils/createGUID';

import { FEATURE_LABELS } from '../constants';
import {
  type FaceRef,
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
  selectedFeatureId?: string;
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
  { bodies, features, selectedFeatureId, selection }: Context,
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
      // Without a doubt on the bodies, there is nothing to click
      const [targetId = '', toolId = ''] = new Set([
        ...selectedBodyIds,
        ...(bodies.length === 2 ? bodies.map(({ id }) => id) : []),
      ]);
      return { ...base, operation: 'join', targetId, toolId, type };
    }

    case 'extrude':
    case 'revolve': {
      const face = findFace(selection, bodies);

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
        (type === 'revolve' ? sketches.at(-1) : undefined);

      if (!sketch && type === 'extrude' && bodies.length > 0) {
        return {
          ...base,
          ...newBody,
          distance: 10,
          sketchId: '',
          throughAll: false,
          type,
        };
      }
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

    case 'mirror': {
      requireBodies(bodies, 1);
      const plane = findFace(selection, bodies);

      return {
        ...base,
        bodyId,
        operation: plane ? 'join' : 'new',
        plane: plane ?? 'YZ',
        type,
      };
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

    case 'pattern': {
      requireBodies(bodies, 1);
      const selectedFeature = features.find(
        ({ id }) => id === selectedFeatureId,
      );
      const repeatedFeature =
        selectedFeature && isRepeatable(selectedFeature)
          ? selectedFeature
          : bodyItems.some(({ kind }) => kind === 'body')
            ? undefined
            : features.findLast(
                (feature) => isRepeatable(feature) && !('edges' in feature),
              );

      return {
        ...base,
        angle: 360,
        axis: 'Z',
        count: 4,
        layout: 'circle',
        operation: 'new',
        source: repeatedFeature
          ? { id: repeatedFeature.id, kind: 'feature' }
          : { id: bodyId, kind: 'body' },
        spacing: 20,
        type,
      };
    }
  }
}

/** First flat face among the selected items. */
export function findFace(
  selection: Selection[],
  bodies: Body[],
): FaceRef | undefined {
  return selection
    .map((item) => createFaceRef(item, bodies))
    .find((ref) => ref !== undefined);
}

export function getFeatureName(type: FeatureType, features: Feature[]): string {
  const label = FEATURE_LABELS[type];
  const numbers = features.map(({ name }) =>
    name.startsWith(`${label} `) ? Number(name.slice(label.length)) || 0 : 0,
  );
  return `${label} ${Math.max(0, ...numbers) + 1}`;
}

/** What changes a body can be repeated on it, otherwise the body can be. */
export function isRepeatable(feature: Feature): boolean {
  return (
    !feature.suppressed &&
    (feature.type === 'pattern' ||
      'edges' in feature ||
      ('targetId' in feature &&
        feature.type !== 'combine' &&
        ['cut', 'join'].includes(feature.operation)))
  );
}

function requireBodies(bodies: Body[], count: number): void {
  if (bodies.length < count) {
    throw new Error(
      count > 1 ? 'Two bodies are needed.' : 'Create a body first.',
    );
  }
}
