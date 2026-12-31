import { BODY_COLORS, MATERIALS } from '../constants';
import {
  type BodyLook,
  type Feature,
  type FeatureOf,
  type MaterialId,
  type SeatRef,
  type SolidResult,
} from '../types/Feature';
import { type BodyLabels } from '../types/Model';
import { type ProfileSelection } from '../types/Selection';
import { isPartName } from './fasteners';
import { replaceSketch } from './moveProfiles';
import { getDefaultProfiles } from './sketchProfile';

const LABELS = ['bodyGroups', 'bodyLooks', 'bodyNames', 'name', 'printFaces'];

/** Timeline with the feature being created or edited, if any. */
export function applyDraft(features: Feature[], draft?: Feature): Feature[] {
  if (!draft) {
    return features;
  }
  const index = features.findIndex(({ id }) => id === draft.id);

  if (index < 0) {
    return [...features, draft];
  }
  return draft.type === 'sketch'
    ? replaceSketch(features, draft)
    : features.with(index, draft);
}

/** The index is the one among all the bodies, which gives the default color. */
export function getBodyLook(
  features: Feature[],
  bodyId: string,
  index: number,
): Required<BodyLook> {
  const { color, material = getDefaultMaterial(features, bodyId) } =
    getChosenLook(features, bodyId);

  return {
    color:
      color ??
      MATERIALS[material].color ??
      BODY_COLORS[index % BODY_COLORS.length],
    material,
  };
}

/** A feature that creates several bodies numbers them after its id. */
export function getBodyName(features: Feature[], bodyId: string): string {
  const [, number] = bodyId.split('/');
  const feature = findCreator(features, bodyId);
  const name = feature?.name ?? 'Body';

  if (feature?.bodyNames?.[bodyId]) {
    return feature.bodyNames[bodyId];
  }
  if (feature?.type === 'lid') {
    const cutName = getBodyName(features, feature.bodyId);

    if (number) {
      return `${cutName} pin ${Number(number) - 1}`;
    }
    return feature.join === 'lip' ? `${cutName} lid` : `${cutName} part 2`;
  }
  return number ? `${name} (${number})` : name;
}

/** What the default look of a body was replaced with. */
export function getChosenLook(features: Feature[], bodyId: string): BodyLook {
  return findCreator(features, bodyId)?.bodyLooks?.[bodyId] ?? {};
}

/** The bodies are named after the feature that creates them. */
export function getCreatorId(bodyId: string): string {
  return bodyId.split('/')[0];
}

/** False for the body of a deleted feature, as long as the model is not rebuilt. */
export function hasCreator(features: Feature[], bodyId: string): boolean {
  return findCreator(features, bodyId) !== undefined;
}

/** Whether two bodies come from the same file, or from the same screws. */
export function haveSameImport(
  features: Feature[],
  bodyId: string,
  otherId: string,
): boolean {
  return (
    getCreatorId(bodyId) === getCreatorId(otherId) &&
    ['import', 'screw'].includes(findCreator(features, bodyId)?.type ?? '')
  );
}

/** Whether two timelines give the same bodies, whatever they are called or look like. */
export function haveSameShapes(
  features: Feature[],
  otherFeatures: Feature[],
): boolean {
  return (
    features.length === otherFeatures.length &&
    features.every((feature, index) => {
      const other = otherFeatures[index];

      return (
        feature === other ||
        Object.keys({ ...feature, ...other }).every(
          (key) =>
            LABELS.includes(key) ||
            feature[key as keyof Feature] === other[key as keyof Feature],
        )
      );
    })
  );
}

/** There is nothing to change in an imported file, except the size of a part of the library. */
export function isEditable(feature: Feature): boolean {
  return feature.type !== 'import' || feature.part?.id !== undefined;
}

/** By default, a sketch is hidden once a feature uses it. */
export function isVisible(
  features: Feature[],
  toggledIds: string[],
  id: string,
): boolean {
  const isUsedSketch = features.some(
    (feature) => usesSketch(feature, id) && !feature.suppressed,
  );
  return toggledIds.includes(id) === isUsedSketch;
}

/** The names of the screws follow their length, except the ones given by the user. */
export function nameScrews(
  features: Feature[],
  labels: Record<string, BodyLabels> = {},
): Feature[] {
  return features.map((feature) => {
    const names = labels[feature.id]?.bodyNames;

    if (feature.type !== 'screw' || !names) {
      return feature;
    }
    const chosenNames = Object.entries(feature.bodyNames ?? {}).filter(
      ([, name]) => !isPartName(name),
    );
    const bodyNames = { ...names, ...Object.fromEntries(chosenNames) };

    return JSON.stringify(bodyNames) === JSON.stringify(feature.bodyNames)
      ? feature
      : { ...feature, bodyNames };
  });
}

/** Uses one more face, or one less. A single body is hollowed: another one replaces it. */
export function toggleFace<Type extends FeatureOf<'deleteFace' | 'hollow'>>(
  feature: Type,
  ref: SeatRef,
): Type {
  const { bodyId, index } = ref;

  if (feature.type === 'hollow' && feature.bodyId !== bodyId) {
    return { ...feature, bodyId, faces: [ref] };
  }
  const { faces } = feature;
  const others = faces.filter(
    (face) => face.bodyId !== bodyId || face.index !== index,
  );

  return {
    ...feature,
    faces: others.length < faces.length ? others : [...faces, ref],
  };
}

/** Uses one more part of a sketch, or one less. */
export function toggleProfile<Type extends FeatureOf<'extrude' | 'revolve'>>(
  feature: Type,
  { index, sketchId }: ProfileSelection,
  features: Feature[],
): Type {
  const { otherProfiles = [] } = feature;
  const toggle = ({
    profiles,
  }: {
    profiles?: number[];
  }): { profiles: number[] } => {
    const sketch = features.find(({ id }) => id === sketchId);
    const indices =
      profiles ?? (sketch?.type === 'sketch' ? getDefaultProfiles(sketch) : []);

    return {
      profiles: indices.includes(index)
        ? indices.filter((other) => other !== index)
        : [...indices, index],
    };
  };

  if (sketchId === feature.sketchId) {
    return { ...feature, ...toggle(feature) };
  }
  return {
    ...feature,
    otherProfiles: usesSketch(feature, sketchId)
      ? otherProfiles
          .map((profile) =>
            profile.sketchId === sketchId
              ? { ...profile, ...toggle(profile) }
              : profile,
          )
          .filter(({ profiles }) => profiles?.length !== 0)
      : [...otherProfiles, { profiles: [index], sketchId }],
  };
}

/** Changes one more body, or one less as long as there is another one. */
export function toggleTarget<Type extends SolidResult>(
  feature: Type,
  bodyId: string,
): Type {
  const { otherTargetIds = [], targetId } = feature;
  const ids = [...new Set([targetId, ...otherTargetIds])];
  const [newTargetId = targetId, ...otherIds] = ids.includes(bodyId)
    ? ids.filter((id) => id !== bodyId)
    : [...ids, bodyId];

  return { ...feature, otherTargetIds: otherIds, targetId: newTargetId };
}

/** Tells whether a solid is made from a sketch, or holes are placed from it. */
export function usesSketch(feature: Feature, sketchId: string): boolean {
  if (feature.type === 'hole') {
    return feature.holes.some(({ sizes }) =>
      sizes?.some(
        ({ from }) => 'sketchId' in from && from.sketchId === sketchId,
      ),
    );
  }
  return (
    'sketchId' in feature &&
    [feature, ...(feature.otherProfiles ?? [])].some(
      (profile) => profile.sketchId === sketchId,
    )
  );
}

/** A material comes with its own color, or leaves the one of the body. */
export function withMaterial(look: BodyLook, material: MaterialId): BodyLook {
  return {
    color: MATERIALS[material].color ? undefined : look.color,
    material,
  };
}

function findCreator(features: Feature[], bodyId: string): Feature | undefined {
  const featureId = getCreatorId(bodyId);

  return features.find(({ id }) => id === featureId);
}

function getDefaultMaterial(features: Feature[], bodyId: string): MaterialId {
  if (findCreator(features, bodyId)?.type !== 'screw') {
    return 'plastic';
  }
  return bodyId.includes('/insert') ? 'brass' : 'steel';
}
