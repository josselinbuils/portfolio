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
import { getFollowedIds, getFollowers } from '../utils/bodyGroups';
import { createCut } from '../utils/cutAxis';
import { usesSketch } from '../utils/features';
import { createSelectedHoles } from '../utils/holes';
import { toggleScrewHole } from '../utils/screwPlan/planScrews';
import { getHoleRadius } from '../utils/screws';
import { placeThread } from '../utils/threads';
import {
  createEdgeRefs,
  createFaceRef,
  createSeatRef,
} from '../utils/topologyRefs';
import { getSelectedBodyIds } from './getSelectedBodyIds';

const POSITION = { x: 0, y: 0, z: 0 };

/** The others come from a file, from the list of bodies or from older documents. */
export type StartableType = Exclude<
  FeatureType,
  'box' | 'cylinder' | 'deleteBody' | 'deleteFace' | 'import' | 'sphere'
>;

type Context = {
  bodies: Body[];
  features: Feature[];
  hiddenIds: string[];
  selectedFeatureId?: string;
  selection: Selection[];
};

/** What is picked on what moves replaces what it is held by. */
export function addSeat(
  feature: FeatureOf<'assemble'>,
  seat: SeatRef,
  features: Feature[],
  bodyIds: string[],
): FeatureOf<'assemble'> {
  const { bodyId } = seat;
  const { from, isWhole } = feature;
  const followedIds =
    from && getFollowedIds(features, bodyIds, from.bodyId, feature);

  return followedIds && !followedIds.includes(bodyId)
    ? { ...feature, to: seat }
    : {
        ...feature,
        ...(isWhole && getFollowers(features, bodyIds, bodyId, followedIds)),
        from: seat,
      };
}

/** Prepares a feature from what is selected. Throws what the user has to do first. */
export function createFeature(
  type: Exclude<StartableType, 'sketch'>,
  { bodies, features, hiddenIds, selectedFeatureId, selection }: Context,
): Feature {
  const base = { id: createGUID(), name: getFeatureName(type, features) };
  const bodyIds = bodies.map(({ id }) => id);
  const bodyItems = selection.filter((item) => item.kind !== 'profile');
  const profileItems = selection.filter((item) => item.kind === 'profile');
  const selectedBodyIds = getSelectedBodyIds(selection);
  const bodyId = selectedBodyIds.at(0) ?? bodies.at(-1)?.id ?? '';
  // Without a doubt on the body, there is no need to click it
  const pickedBodyId =
    selectedBodyIds.at(0) ?? (bodies.length === 1 ? bodyId : '');
  const newBody: SolidResult = {
    operation: 'new',
    ...(selectedBodyIds.length > 1 && {
      otherTargetIds: selectedBodyIds.slice(1),
    }),
    targetId: bodyId,
  };

  // What was just imported, for instance
  const movedId =
    selectedBodyIds.at(0) ??
    bodies.find(({ id }) => id === selectedFeatureId)?.id ??
    bodyId;
  const areBodiesSelected =
    selectedBodyIds.length > 1 &&
    bodyItems.every(({ kind }) => kind === 'body');
  const followers = getFollowers(
    features,
    bodyIds,
    movedId,
    areBodiesSelected ? selectedBodyIds : undefined,
  );

  switch (type) {
    case 'assemble':
      requireBodies(bodies, 2);
      return bodyItems
        .flatMap((item) => createSeatRef(item, bodies) ?? [])
        .reduce<FeatureOf<'assemble'>>(
          (feature, seat) => addSeat(feature, seat, features, bodyIds),
          {
            ...base,
            angle: 0,
            distance: 0,
            isFlipped: false,
            isWhole: true,
            type,
          },
        );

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
      const create = (result: SketchProfile & SolidResult): Feature =>
        type === 'extrude'
          ? { ...base, ...result, distance: 10, throughAll: false, type }
          : { ...base, ...result, angle: 360, type };

      if (face) {
        return {
          ...create({
            operation: 'join',
            sketchId: '',
            targetId: face.bodyId,
          }),
          face,
        } as Feature;
      }
      const sketches = features.filter((feature) => feature.type === 'sketch');
      const isUsed = (id: string) =>
        features.some((feature) => usesSketch(feature, id));
      const pickedId = profileItems.at(0)?.sketchId;
      const sketch =
        sketches.find(({ id }) => id === pickedId) ??
        sketches.findLast(({ id }) => !isUsed(id)) ??
        (type === 'revolve' ? sketches.at(-1) : undefined);

      if (!sketch && bodies.length > 0) {
        return create({ ...newBody, sketchId: '' });
      }
      if (!sketch) {
        throw new Error('Draw a sketch or select a flat face first.');
      }
      const { [sketch.id]: profiles = [], ...others } = Object.fromEntries(
        [...Map.groupBy(profileItems, ({ sketchId }) => sketchId)].map(
          ([sketchId, items]) => [sketchId, items.map(({ index }) => index)],
        ),
      );
      const otherProfiles = Object.entries(others).map(
        ([sketchId, indices]) => ({ profiles: indices, sketchId }),
      );

      return create({
        ...(typeof sketch.plane === 'string'
          ? newBody
          : { operation: 'join', targetId: sketch.plane.bodyId }),
        ...(otherProfiles.length > 0 && { otherProfiles }),
        ...(profiles.length > 0 && { profiles }),
        sketchId: sketch.id,
      });
    }

    case 'hole': {
      requireBodies(bodies, 1);
      const settings = {
        ...base,
        depth: 10,
        kind: 'plain',
        play: 0.4,
        screw: 'M3',
        throughAll: true,
        type,
      } as const;

      return {
        ...settings,
        holes: createSelectedHoles(bodyItems, bodies, getHoleRadius(settings)),
      };
    }

    case 'hollow':
      requireBodies(bodies, 1);
      return {
        ...base,
        bodyId: pickedBodyId,
        faces: bodyItems.flatMap((item) =>
          item.kind === 'face' && item.bodyId === pickedBodyId
            ? (createSeatRef(item, bodies) ?? [])
            : [],
        ),
        thickness: 2,
        type,
      };

    case 'lid':
      requireBodies(bodies, 1);
      return {
        ...base,
        ...createCut(
          { bodyId: pickedBodyId, plane: findFace(selection, bodies) ?? 'XY' },
          bodies,
        ),
        gap: 0.2,
        join: 'lip',
        lip: 4,
        pin: 5,
        type,
      };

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
        ...followers,
        bodyId: movedId,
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

    case 'scale':
      requireBodies(bodies, 1);
      return { ...base, ...followers, bodyId: movedId, factor: 1, type };

    case 'screw': {
      requireBodies(bodies, 1);
      const screw = {
        ...base,
        hasWasher: false,
        holes: [],
        ignoredIds: [],
        isAll: true,
        isFlipped: false,
        type,
      };
      return bodyItems.reduce<FeatureOf<'screw'>>((feature, item) => {
        const changed = toggleScrewHole(
          { ...feature, isAll: false },
          item,
          bodies,
          hiddenIds,
        );

        // Another edge of the same hole would take it away
        return changed && changed.holes.length > feature.holes.length
          ? changed
          : feature;
      }, screw);
    }

    case 'thread': {
      requireBodies(bodies, 1);
      const thread: FeatureOf<'thread'> = {
        ...base,
        isFlipped: false,
        isLeftHanded: false,
        isWhole: true,
        length: 10,
        pitch: 1,
        play: 0.4,
        type,
      };
      return (
        bodyItems
          .map((item) => placeThread(thread, item, bodies))
          .find((item) => item !== undefined) ?? thread
      );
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
  return getNextName(
    FEATURE_LABELS[type],
    features.map(({ name }) => name),
  );
}

/** Numbers what is called like others. */
export function getNextName(label: string, names: string[]): string {
  const numbers = names.map((name) =>
    name.startsWith(`${label} `) ? Number(name.slice(label.length)) || 0 : 0,
  );
  return `${label} ${Math.max(0, ...numbers) + 1}`;
}

/** What changes a body can be repeated on it, otherwise the body can be. */
export function isRepeatable(feature: Feature): boolean {
  return (
    !feature.suppressed &&
    (feature.type === 'hole' ||
      feature.type === 'pattern' ||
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
