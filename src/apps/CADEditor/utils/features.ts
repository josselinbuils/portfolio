import { type Feature } from '../types/Feature';

/** Timeline with the feature being created or edited, if any. */
export function applyDraft(features: Feature[], draft?: Feature): Feature[] {
  if (!draft) {
    return features;
  }
  const index = features.findIndex(({ id }) => id === draft.id);

  return index >= 0 ? features.with(index, draft) : [...features, draft];
}

/** A feature that creates several bodies numbers them after its id. */
export function getBodyName(features: Feature[], bodyId: string): string {
  const [featureId, number] = bodyId.split('/');
  const feature = features.find(({ id }) => id === featureId);
  const name = feature?.name ?? 'Body';

  if (feature?.bodyNames?.[bodyId]) {
    return feature.bodyNames[bodyId];
  }
  return number ? `${name} (${number})` : name;
}

/** By default, a sketch is hidden once a feature uses it. */
export function isVisible(
  features: Feature[],
  toggledIds: string[],
  id: string,
): boolean {
  const isUsedSketch = features.some(
    (feature) =>
      'sketchId' in feature && feature.sketchId === id && !feature.suppressed,
  );
  return toggledIds.includes(id) === isUsedSketch;
}
