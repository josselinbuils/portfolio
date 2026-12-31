import {
  type Feature,
  type FeatureOf,
  type SketchProfile,
} from '../../../types/Feature';
import { getFollowedIds } from '../../../utils/bodyGroups';
import { usesSketch } from '../../../utils/features';
import { getDefaultProfiles } from '../../../utils/sketchProfile';

type Move = FeatureOf<'move'>;
type Rounding = FeatureOf<'chamfer' | 'fillet'>;
type Sweep = FeatureOf<'extrude' | 'revolve'>;

const HOLE_KEYS = ['depth', 'kind', 'play', 'screw', 'throughAll'] as const;

/** What two features that can be merged may have different. */
const OWN_KEYS = [
  'bodyGroups',
  'bodyLooks',
  'bodyNames',
  'id',
  'name',
  'operation',
  'otherProfiles',
  'printFaces',
  'profiles',
  'sketchId',
  'targetId',
];

/** Timelines where a feature does what two of them did, if it can. */
export function mergeFeatures(
  features: Feature[],
  firstIndex: number,
  secondIndex: number,
): Feature[][] {
  const first = features[firstIndex];
  const second = features[secondIndex];
  const merged = merge(features, first, second);

  if (!merged) {
    return [];
  }
  const others = features.filter((feature) => feature !== second);
  const sketches = features.filter(
    (feature, index) =>
      index > firstIndex &&
      index < secondIndex &&
      usesSketch(second, feature.id),
  );

  return [
    // Where the first one is, with the sketches it now needs
    others
      .filter((feature) => !sketches.includes(feature))
      .flatMap((feature) =>
        feature === first ? [...sketches, merged] : [feature],
      ),
    // Where the second one is
    features.with(secondIndex, merged).filter((feature) => feature !== first),
  ];
}

/** The other ones are not meant to change together. */
function haveSamePlane(features: Feature[], sources: SketchProfile[]): boolean {
  const planes = sources.map(({ sketchId }) => {
    const sketch = features.find(({ id }) => id === sketchId);

    return sketch?.type === 'sketch'
      ? JSON.stringify([sketch.plane, sketch.offset])
      : undefined;
  });

  return planes[0] !== undefined && new Set(planes).size === 1;
}

function haveSameSettings(first: Sweep, second: Sweep): boolean {
  const serialise = (feature: Sweep) =>
    JSON.stringify(
      Object.entries(feature)
        .filter(
          ([key, value]) =>
            !OWN_KEYS.includes(key) && value !== undefined && value !== false,
        )
        .sort(([a], [b]) => a.localeCompare(b)),
    );
  const isSameResult =
    first.operation === second.operation && first.targetId === second.targetId;
  const isAddedToFirst =
    first.operation === 'new' &&
    second.operation === 'join' &&
    second.targetId === first.id;

  return (
    first.sketchId !== '' &&
    second.sketchId !== '' &&
    (isSameResult || isAddedToFirst) &&
    serialise(first) === serialise(second)
  );
}

function isRounding(feature: Feature): feature is Rounding {
  return feature.type === 'chamfer' || feature.type === 'fillet';
}

function isSweep(feature: Feature): feature is Sweep {
  return feature.type === 'extrude' || feature.type === 'revolve';
}

/** Undefined when they do different things. */
function merge(
  features: Feature[],
  first: Feature,
  second: Feature,
): Feature | undefined {
  if (first.type !== second.type || first.suppressed || second.suppressed) {
    return;
  }
  if (isRounding(first) && isRounding(second)) {
    return first.size === second.size
      ? { ...first, edges: [...first.edges, ...second.edges] }
      : undefined;
  }
  if (first.type === 'hole' && second.type === 'hole') {
    return HOLE_KEYS.every((key) => first[key] === second[key])
      ? { ...first, holes: [...first.holes, ...second.holes] }
      : undefined;
  }
  if (first.type === 'move' && second.type === 'move') {
    return mergeMoves(features, first, second);
  }
  return isSweep(first) &&
    isSweep(second) &&
    haveSameSettings(first, second) &&
    haveSamePlane(features, [first, second])
    ? { ...first, ...mergeProfiles(features, [first, second]) }
    : undefined;
}

/** Only the ones that do not turn the body. */
function mergeMoves(
  features: Feature[],
  first: Move,
  second: Move,
): Move | undefined {
  const [object, otherObject] = [first, second].map((move) => {
    const { bodyId, isAll, isWhole = false, otherBodyIds } = move;
    const bodyIds = [first.bodyId, second.bodyId];

    return isAll
      ? 'all'
      : JSON.stringify([
          isWhole,
          otherBodyIds !== undefined,
          getFollowedIds(features, bodyIds, bodyId, move).sort(),
        ]);
  });
  const isTurning = [first, second].some(
    ({ rotationX, rotationY, rotationZ }) =>
      rotationX !== 0 || rotationY !== 0 || rotationZ !== 0,
  );

  return object === otherObject && !isTurning
    ? {
        ...first,
        x: first.x + second.x,
        y: first.y + second.y,
        z: first.z + second.z,
      }
    : undefined;
}

function mergeProfiles(
  features: Feature[],
  sources: SketchProfile[],
): SketchProfile {
  const items = sources.flatMap(({ otherProfiles = [], ...profile }) => [
    profile,
    ...otherProfiles,
  ]);
  const [{ profiles, sketchId }, ...otherProfiles] = [
    ...Map.groupBy(items, (item) => item.sketchId),
  ].map(([id, parts]) => {
    const sketch = features.find((feature) => feature.id === id);
    // Nothing is picked when everything is used
    const isWhole = parts.every((part) => part.profiles === undefined);

    return {
      profiles:
        isWhole || sketch?.type !== 'sketch'
          ? undefined
          : [
              ...new Set(
                parts.flatMap(
                  (part) => part.profiles ?? getDefaultProfiles(sketch),
                ),
              ),
            ].sort((a, b) => a - b),
      sketchId: id,
    };
  });

  return {
    otherProfiles: otherProfiles.length > 0 ? otherProfiles : undefined,
    profiles,
    sketchId,
  };
}
