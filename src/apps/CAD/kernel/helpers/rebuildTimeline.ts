import { type Feature } from '../../types/Feature';

export type TimelineStep<State> = {
  error?: string;
  feature: Feature;
  /** State once the feature is applied, or the previous one if it failed. */
  state: State;
};

/**
 * Applies the features one after the other. The steps before the first changed
 * feature are reused, and a feature that fails does not stop the next ones.
 */
export async function rebuildTimeline<State>(
  features: Feature[],
  previousSteps: TimelineStep<State>[],
  initialState: State,
  applyFeature: (state: State, feature: Feature) => Promise<State>,
  getErrorMessage: (error: unknown, feature: Feature) => string,
): Promise<TimelineStep<State>[]> {
  const changedIndex = features.findIndex(
    (feature, index) =>
      index >= previousSteps.length ||
      serialise(feature) !== serialise(previousSteps[index].feature),
  );
  const steps = previousSteps.slice(
    0,
    changedIndex >= 0 ? changedIndex : features.length,
  );

  for (const feature of features.slice(steps.length)) {
    const state = steps.at(-1)?.state ?? initialState;

    try {
      steps.push({
        feature,
        state: feature.suppressed ? state : await applyFeature(state, feature),
      });
    } catch (error) {
      steps.push({ error: getErrorMessage(error, feature), feature, state });
    }
  }
  return steps;
}

/** The groups, the names, the looks and the sides to print on do not change the shapes. */
export function serialise(feature: Feature): string {
  return JSON.stringify({
    ...feature,
    bodyGroups: undefined,
    bodyLooks: undefined,
    bodyNames: undefined,
    name: undefined,
    printFaces: undefined,
  });
}
