import {
  type EdgeRef,
  type Feature,
  type FeatureOf,
} from '../../../types/Feature';
import { usesSketch } from '../../../utils/features';
import { applyFeature, INITIAL_STATE, type KernelState } from '../applyFeature';
import { deleteUnusedShapes } from '../deleteUnusedShapes';
import { meshShape } from '../meshShape';
import { type TimelineStep } from '../rebuildTimeline';
import { findLongerEdge } from '../roundEdges';
import { getEdges } from '../roundings';
import { haveSameBodies } from './haveSameBodies';
import { mergeFeatures } from './mergeFeatures';
import { pinRefs, unpinRefs } from './pinRefs';

type Rounding = FeatureOf<'chamfer' | 'fillet'>;

type Step = TimelineStep<KernelState> & {
  /** The feature, which only depends on the place of what it uses. */
  pinned: Feature;
};

/** How much a fillet may shorten the edges it meets, compared with its radius. */
const MAX_CORNER = 6;
/** No other change is tried after it, in milliseconds. */
const MAX_DURATION = 60_000;

/**
 * Merges the features that do the same thing, and removes the ones that change
 * nothing. Each change is tried, and only kept when it gives the same bodies.
 */
export async function cleanUpTimeline(
  initialSteps: TimelineStep<KernelState>[],
): Promise<TimelineStep<KernelState>[]> {
  const deadline = Date.now() + MAX_DURATION;
  const pinnedSteps = initialSteps.map((step, index): Step => ({
    ...step,
    pinned: pinRefs(step.feature, getStateBefore(initialSteps, index)),
  }));
  const steps = await removeSteps(
    await mergeSteps(pinnedSteps, deadline),
    pinnedSteps,
    deadline,
  );
  const cleanedSteps = removeUnusedSketches(steps, initialSteps);
  deleteUnusedShapes(initialSteps, cleanedSteps);

  return cleanedSteps;
}

/** Undefined when it fails while it did not before. */
async function applyNext(
  steps: Step[],
  pinned: Feature,
  initialSteps: Step[],
): Promise<Step[] | undefined> {
  const state = steps.at(-1)?.state ?? INITIAL_STATE;
  const feature = unpinRefs(pinned, state);

  try {
    return [
      ...steps,
      {
        feature,
        pinned,
        state: feature.suppressed ? state : await applyFeature(state, feature),
      },
    ];
  } catch (error) {
    // The memory of the kernel is corrupted
    if (error instanceof WebAssembly.RuntimeError) {
      throw error;
    }
    const initialStep = initialSteps.find((step) => step.pinned === pinned);

    return initialStep?.error
      ? [...steps, { ...initialStep, state }]
      : undefined;
  }
}

/** The sketches are only removed once nothing uses them. */
function canBeRemoved({ error, feature }: Step): boolean {
  return !feature.suppressed && !error && feature.type !== 'sketch';
}

/** The first of the timelines that gives the same bodies, if any. */
async function findSameSteps(
  timelines: Feature[][],
  steps: Step[],
  /** Whose shapes are still needed. */
  initialSteps: Step[],
  deadline: number,
): Promise<Step[] | undefined> {
  for (const features of timelines) {
    if (Date.now() > deadline) {
      return;
    }
    const start = features.findIndex(
      (feature, index) => feature !== steps.at(index)?.pinned,
    );
    let newSteps = steps.slice(0, start >= 0 ? start : features.length);
    let isApplied = true;

    for (const feature of features.slice(newSteps.length)) {
      const nextSteps = await applyNext(newSteps, feature, initialSteps);

      if (!nextSteps) {
        isApplied = false;
        break;
      }
      newSteps = nextSteps;
    }
    const isSame = isApplied && haveSameEnd(newSteps, steps);
    deleteUnusedShapes(isSame ? steps : newSteps, [
      ...initialSteps,
      ...(isSame ? newSteps : steps),
    ]);

    if (isSame) {
      return newSteps;
    }
  }
}

/**
 * The edges of the last fillet are the ones the body had before the other one,
 * without the ones that this other one created.
 */
function findSharpEdges(steps: Step[], otherIndex: number): EdgeRef[] {
  const { edges, size } = steps.at(-1)!.pinned as Rounding;
  const { bodies } = getStateBefore(steps, steps.length - 1);
  const previousBodies = getStateBefore(steps, otherIndex).bodies;

  return edges.flatMap((ref) => {
    const body = bodies.get(ref.bodyId);
    const previousBody = previousBodies.get(ref.bodyId);

    if (!body || !previousBody) {
      return [];
    }
    const [edge] = getEdges(body, [ref]);
    const hashCode = findLongerEdge(
      previousBody,
      edge,
      MAX_CORNER * size,
    )?.hashCode;
    const sharpEdge = meshShape(previousBody).edges.find(
      (item) => item.hashCode === hashCode,
    );

    return sharpEdge ? [{ ...ref, center: sharpEdge.center }] : [];
  });
}

/** Timelines where the last feature is merged with a previous one. */
function getMergedTimelines(steps: Step[], otherIndex: number): Feature[][] {
  const { error, feature } = steps[otherIndex];
  const last = steps.at(-1)!;

  if (error || last.error || feature.type !== last.feature.type) {
    return [];
  }
  const features = steps.map(({ pinned }) => pinned);

  if ('edges' in last.pinned) {
    if (last.pinned.size !== (feature as Rounding).size) {
      return [];
    }
    features[features.length - 1] = {
      ...last.pinned,
      edges: findSharpEdges(steps, otherIndex),
    };
  }
  return mergeFeatures(features, otherIndex, features.length - 1);
}

function getStateBefore(
  steps: TimelineStep<KernelState>[],
  index: number,
): KernelState {
  return index > 0 ? steps[index - 1].state : INITIAL_STATE;
}

function haveSameEnd(steps: Step[], others: Step[]): boolean {
  return haveSameBodies(
    getStateBefore(steps, steps.length),
    getStateBefore(others, others.length),
  );
}

/** Whether a later feature repeats what this one does. */
function isReferenced(steps: Step[], index: number): boolean {
  const { id } = steps[index].feature;

  return steps
    .slice(index + 1)
    .some(
      ({ feature }) => feature.type === 'pattern' && feature.source.id === id,
    );
}

function isSketchUsed(features: Feature[], sketchId: string): boolean {
  return features.some(
    (feature) =>
      usesSketch(feature, sketchId) ||
      (feature.type === 'revolve' &&
        typeof feature.axis === 'object' &&
        'sketchId' in feature.axis &&
        feature.axis.sketchId === sketchId),
  );
}

/** Whether the bodies are the same before and after a feature. */
function isUseless(steps: Step[], index: number): boolean {
  return (
    canBeRemoved(steps[index]) &&
    haveSameBodies(steps[index].state, getStateBefore(steps, index))
  );
}

/** Goes through the timeline once, so that what comes next is not computed each time. */
async function mergeSteps(
  initialSteps: Step[],
  deadline: number,
): Promise<Step[]> {
  let steps: Step[] = [];

  for (const [index, step] of initialSteps.entries()) {
    const isUnchanged = steps.at(-1) === initialSteps.at(index - 1);
    const newSteps =
      isUnchanged || index === 0
        ? [...steps, step]
        : await applyNext(steps, step.pinned, initialSteps);

    if (!newSteps) {
      // What was merged is not the same for this one
      deleteUnusedShapes(steps, initialSteps);
      return initialSteps;
    }
    if (isReferenced(initialSteps, index)) {
      steps = newSteps;
      continue;
    }
    if (isUseless(newSteps, newSteps.length - 1)) {
      deleteUnusedShapes(newSteps, [...initialSteps, ...steps]);
      continue;
    }
    steps = newSteps;

    for (let other = steps.length - 2; other >= 0; other--) {
      const mergedSteps = await findSameSteps(
        getMergedTimelines(steps, other),
        steps,
        initialSteps,
        deadline,
      );

      if (mergedSteps) {
        steps = mergedSteps;
        break;
      }
    }
  }
  if (haveSameEnd(steps, initialSteps)) {
    return steps;
  }
  deleteUnusedShapes(steps, initialSteps);

  return initialSteps;
}

/** Starts with the features that do nothing at once, the other ones take longer. */
async function removeSteps(
  initialSteps: Step[],
  keptSteps: Step[],
  deadline: number,
): Promise<Step[]> {
  let steps = initialSteps;
  const ids = steps
    .map((step, index) => ({
      isFirst: isUseless(steps, index),
      step,
    }))
    .reverse()
    .sort((a, b) => Number(b.isFirst) - Number(a.isFirst))
    .filter(({ step }) => canBeRemoved(step))
    .map(({ step }) => step.feature.id);

  for (const id of ids) {
    const features = steps
      .map(({ pinned }) => pinned)
      .filter((feature) => feature.id !== id);

    steps =
      (await findSameSteps([features], steps, keptSteps, deadline)) ?? steps;
  }
  return steps;
}

/** The last sketches may be there for what comes next. */
function removeUnusedSketches(
  steps: Step[],
  initialSteps: TimelineStep<KernelState>[],
): TimelineStep<KernelState>[] {
  const features = steps.map(({ feature }) => feature);
  const initialFeatures = initialSteps.map(({ feature }) => feature);
  const lastIndex = features.findLastIndex(({ type }) => type !== 'sketch');
  const removedIds = features.flatMap(({ id, type }, index) =>
    type === 'sketch' &&
    !isSketchUsed(features, id) &&
    (index < lastIndex || isSketchUsed(initialFeatures, id))
      ? [id]
      : [],
  );

  return steps
    .filter(({ feature }) => !removedIds.includes(feature.id))
    .map(({ error, feature, state }) => ({
      error,
      feature,
      state: {
        ...state,
        sketches: new Map(
          [...state.sketches].filter(([id]) => !removedIds.includes(id)),
        ),
      },
    }));
}
