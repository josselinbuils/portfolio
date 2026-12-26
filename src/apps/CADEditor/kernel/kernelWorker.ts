import {
  type AnyShape,
  compoundShapes,
  exportSTEP,
  getOC,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import wasmUrl from 'replicad-opencascadejs/wasm?url';

import { BODY_COLORS } from '../constants';
import {
  type Feature,
  type FeatureType,
  type FileFormat,
} from '../types/Feature';
import { type Measure, type MeasuredItem } from '../types/Measure';
import { type Body, type Model, type Pivot } from '../types/Model';
import { applyFeature, type KernelState } from './helpers/applyFeature';
import { getSeat } from './helpers/assemble';
import { FeatureError } from './helpers/FeatureError';
import { findRounding } from './helpers/findRounding';
import { measure } from './helpers/measure';
import { meshShape } from './helpers/meshShape';
import { rebuildTimeline, type TimelineStep } from './helpers/rebuildTimeline';

const HINTS: Partial<Record<FeatureType, string>> = {
  chamfer: 'The chamfer does not fit on these edges. Try a smaller distance.',
  fillet: 'The fillet does not fit on these edges. Try a smaller radius.',
  import: 'This file could not be read.',
  revolve: 'The sketch must stay on one side of the axis.',
};
const INITIAL_STATE: KernelState = { bodies: new Map(), sketches: new Map() };

let steps: TimelineStep<KernelState>[] = [];

const kernel = {
  exportFile(
    format: FileFormat,
    bodyNames: Record<string, string>,
  ): Promise<Blob> {
    const shapes = [...getBodies(steps)]
      .map(([id, shape], index) => ({
        color: BODY_COLORS[index % BODY_COLORS.length],
        id,
        name: bodyNames[id],
        shape,
      }))
      .filter(({ id }) => Object.hasOwn(bodyNames, id));

    return Promise.resolve(
      format === 'step'
        ? exportSTEP(shapes)
        : compoundShapes(shapes.map(({ shape }) => shape.clone())).blobSTL({
            angularTolerance: 0.1,
            binary: true,
            tolerance: 0.01,
          }),
    );
  },

  /** The faces are given by their hash code. */
  findRounding(bodyId: string, faces: number[]): Promise<string | undefined> {
    return Promise.resolve(
      faces
        .map((face) => findRounding(steps, bodyId, face))
        .find((id) => id !== undefined),
    );
  },

  measure(items: MeasuredItem[]): Promise<Measure> {
    return Promise.resolve(measure(getBodies(steps), items));
  },

  /** Also gives what the feature being created or edited needs to be shown. */
  async rebuild(features: Feature[], draftId?: string): Promise<Model> {
    const previousSteps = steps;
    steps = await rebuildTimeline(
      features,
      previousSteps,
      INITIAL_STATE,
      applyFeature,
      getErrorMessage,
    );
    deleteUnusedShapes(previousSteps);

    const { sketches } = steps.at(-1)?.state ?? INITIAL_STATE;
    const draft = features.find(({ id }) => id === draftId);
    const previousBodies = getBodies(
      steps.slice(0, draft ? features.indexOf(draft) : 0),
    );

    return {
      bodies: meshBodies(getBodies(steps)),
      errors: Object.fromEntries(
        steps.flatMap(({ error, feature }) =>
          error === undefined ? [] : [[feature.id, error]],
        ),
      ),
      movedSketches: Object.fromEntries(
        steps.flatMap(({ feature, state }) => {
          const shapes = state.sketches.get(feature.id)?.shapes;

          return feature.type === 'sketch' &&
            shapes &&
            shapes !== feature.shapes
            ? [[feature.id, shapes]]
            : [];
        }),
      ),
      pickableBodies:
        draft && ('edges' in draft || draft.type === 'assemble')
          ? meshBodies(previousBodies)
          : undefined,
      pivot:
        draft?.type === 'move'
          ? getPivot(previousBodies.get(draft.bodyId))
          : undefined,
      seat:
        draft?.type === 'assemble' &&
        draft.to &&
        steps[features.indexOf(draft)].error === undefined
          ? getSeat(previousBodies, draft.to)
          : undefined,
      sketchPlanes: Object.fromEntries(
        [...sketches].map(([id, { plane }]) => [id, plane]),
      ),
    };
  },
};

export type Kernel = typeof kernel;

export type KernelRequest = {
  args: unknown[];
  id: number;
  method: keyof Kernel;
};

export type KernelResponse = ({ error: string } | { result: unknown }) & {
  id: number;
};

const ready = initOpenCascade({
  locateFile: () => wasmUrl,
  print: () => {},
}).then(setOC);

// Also triggers the error event of the worker in the page
ready.catch(reportError);

// Requests share the timeline, so they are processed one at a time
let queue: Promise<unknown> = ready;

self.addEventListener(
  'message',
  ({ data: { args, id, method } }: MessageEvent<KernelRequest>) => {
    queue = queue
      .then(() =>
        (kernel[method] as (...params: unknown[]) => Promise<unknown>)(...args),
      )
      .then(
        (result) => self.postMessage({ id, result } satisfies KernelResponse),
        (error: unknown) =>
          self.postMessage({
            error: String(error),
            id,
          } satisfies KernelResponse),
      );
  },
);

/** The kernel's memory is not garbage collected. */
function deleteUnusedShapes(previousSteps: TimelineStep<KernelState>[]): void {
  const getShapes = (items: TimelineStep<KernelState>[]) =>
    new Set<Shape3D>(items.flatMap(({ state }) => [...state.bodies.values()]));

  getShapes(previousSteps)
    .difference(getShapes(steps))
    .forEach((shape) => shape.delete());
}

function getBodies(
  items: TimelineStep<KernelState>[],
): ReadonlyMap<string, Shape3D> {
  return (items.at(-1)?.state ?? INITIAL_STATE).bodies;
}

function getErrorMessage(error: unknown, { type }: Feature): string {
  // The memory of the kernel is corrupted, going on would give wrong results
  if (error instanceof WebAssembly.RuntimeError) {
    throw error;
  }
  if (error instanceof FeatureError) {
    return error.message;
  }
  console.debug(
    type,
    error instanceof WebAssembly.Exception
      ? getOC().getExceptionMessage(error)
      : error,
  );
  return HINTS[type] ?? 'The kernel could not compute this operation.';
}

function getPivot(body: Shape3D | undefined): Pivot | undefined {
  if (body) {
    const { center, depth, height, width } = body.boundingBox;
    return { center, radius: Math.hypot(depth, height, width) / 2 };
  }
}

function meshBodies(bodies: ReadonlyMap<string, AnyShape>): Body[] {
  return [...bodies].map(([id, shape]) => ({ ...meshShape(shape), id }));
}
