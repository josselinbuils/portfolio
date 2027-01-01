import { type AnyShape, getOC, setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import wasmUrl from 'replicad-opencascadejs/wasm?url';

import {
  type Feature,
  type FeatureType,
  type FileFormat,
  type Point3,
} from '../types/Feature';
import { type Measure, type MeasuredItem } from '../types/Measure';
import { type Body, type Model, type Plane } from '../types/Model';
import { type PrintReport } from '../types/PrintReport';
import { type Progress } from '../types/Progress';
import { getBodyName } from '../utils/features';
import {
  applyFeature,
  getPatternAxis,
  getPatternTool,
  INITIAL_STATE,
  type KernelState,
} from './helpers/applyFeature';
import { getSeat } from './helpers/assemble';
import { BrowserStore } from './helpers/BrowserStore';
import { cleanUpTimeline } from './helpers/cleanUp/cleanUpTimeline';
import { deleteUnusedShapes } from './helpers/deleteUnusedShapes';
import {
  exportBodies,
  type ExportedBody,
  type ExportedFile,
} from './helpers/exportBodies';
import { FeatureError } from './helpers/FeatureError';
import { findRounding } from './helpers/findRounding';
import { getMovedIds } from './helpers/getMovedIds';
import { getPivot } from './helpers/getPivot';
import { measure } from './helpers/measure';
import { meshShape } from './helpers/meshShape';
import { checkPrint } from './helpers/printCheck/checkPrint';
import {
  rebuildTimeline,
  serialise,
  type TimelineStep,
} from './helpers/rebuildTimeline';

const HINTS: Partial<Record<FeatureType, string>> = {
  chamfer: 'The chamfer does not fit on these edges. Try a smaller distance.',
  deleteFace: 'The faces around could not be extended. Try with other faces.',
  fillet: 'The fillet does not fit on these edges. Try a smaller radius.',
  hole: 'The holes could not be cut. Try to move them.',
  hollow:
    'These walls do not fit in the body. Try another thickness, or other open faces.',
  import: 'This file could not be read.',
  lid: 'The body could not be cut there. Try another height.',
  revolve: 'The sketch must stay on one side of the axis.',
  thread: 'This thread cannot be made here. Try another pitch.',
};

/** Once nothing has changed for this long. */
const SAVE_DELAY_MS = 1000;
/** The documents that are built faster are not worth the room. */
const SLOW_BUILD_MS = 500;

/** The address of the worker changes with the kernel, which may then build other shapes. */
const savedModels = new BrowserStore<Model>(
  'cad-editor-models',
  import.meta.url,
);

/** Time spent on the document since it was opened. */
let buildTime = 0;
let saveTimer: number | undefined;
let steps: TimelineStep<KernelState>[] = [];

const kernel = {
  /** Undefined when the body no longer exists. */
  checkPrint(
    bodyId: string,
    nozzle: number,
    down?: Point3,
  ): Promise<PrintReport | undefined> {
    const body = getState(steps).bodies.get(bodyId);

    return Promise.resolve(body && checkPrint(body, nozzle, down));
  },

  /** Gives a shorter timeline with the same bodies, or the same one. */
  async cleanUp(features: Feature[]): Promise<Feature[]> {
    await updateSteps(features);
    steps = await cleanUpTimeline(steps);

    return steps.map(({ feature }) => feature);
  },

  async exportFile(
    format: FileFormat,
    bodies: (ExportedBody & { id: string })[],
  ): Promise<ExportedFile> {
    const shapes = getState(steps).bodies;

    return exportBodies(
      format,
      bodies.flatMap(({ id, ...body }) => {
        const shape = shapes.get(id);
        return shape ? [{ ...body, shape }] : [];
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
    return Promise.resolve(measure(getState(steps).bodies, items));
  },

  /** Also gives what the feature being created or edited needs to be shown. */
  async rebuild(features: Feature[], draftId?: string): Promise<Model> {
    const start = performance.now();

    self.clearTimeout(saveTimer);

    if (isOtherDocument(features)) {
      buildTime = 0;
    }
    await updateSteps(features);

    const { bodies, importedLabels, sketches } = getState(steps);
    const draft = features.find(({ id }) => id === draftId);
    const previousState = getState(
      steps.slice(0, draft ? features.indexOf(draft) : 0),
    );
    const previousBodies = previousState.bodies;
    const isDraftValid =
      draft && steps[features.indexOf(draft)].error === undefined;

    const model: Model = {
      axis: isDraftValid ? getAxis(previousState, draft) : undefined,
      bodies: meshBodies(bodies, features),
      errors: Object.fromEntries(
        steps.flatMap(({ error, feature }) =>
          error === undefined ? [] : [[feature.id, error]],
        ),
      ),
      importedLabels: Object.fromEntries(importedLabels),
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
        draft &&
        ('edges' in draft ||
          [
            'assemble',
            'combine',
            'deleteFace',
            'extrude',
            'hole',
            'hollow',
            'lid',
            'mirror',
            'pattern',
            'revolve',
            'screw',
            'thread',
          ].includes(draft.type))
          ? meshBodies(previousBodies, features)
          : undefined,
      pivot:
        (draft?.type === 'move' || draft?.type === 'scale') &&
        previousBodies.has(draft.bodyId)
          ? getPivot(
              getMovedIds(previousState, draft).map((id) =>
                previousBodies.get(id)!,
              ),
            )
          : undefined,
      screws: draft && getState(steps).screws.get(draft.id),
      sketchPlanes: Object.fromEntries(
        [...sketches].map(([id, { plane }]) => [id, plane]),
      ),
    };
    buildTime += performance.now() - start;

    if (!draft && buildTime > SLOW_BUILD_MS) {
      saveTimer = self.setTimeout(
        () => void savedModels.add(encodeShapes(features), model),
        SAVE_DELAY_MS,
      );
    }
    return model;
  },
};

export type Kernel = typeof kernel;

export type KernelRequest = {
  args: unknown[];
  id: number;
  method: keyof Kernel;
};

export type KernelResponse =
  | { error: string; id: number }
  | { id: number; result: unknown }
  | { preview: Model }
  | { progress: Progress };

// Nothing reads it, and it can be large
if ('caches' in self) {
  void caches.delete('cad-editor-solids-2');
}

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
    // At once, as the kernel may still be loading
    const preview =
      method === 'rebuild'
        ? showSavedModel(...(args as [Feature[], string?]))
        : undefined;

    queue = queue
      .then(() => preview)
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

function encodeShapes(features: Feature[]): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(features.map(serialise).join());
}

/** Axis the arrow of the feature being edited is dragged along. */
function getAxis(state: KernelState, feature: Feature): Plane | undefined {
  if (feature.type === 'assemble') {
    return feature.to && getSeat(state.bodies, feature.to);
  }
  if (feature.type === 'pattern' && feature.layout === 'row') {
    const { normal } = getPatternAxis(state, feature);
    const { roundings, solids, targetId } = getPatternTool(state, feature);
    const shape = solids.at(0) ?? roundings[0].edges[0];
    const [min, max] = (state.bodies.get(targetId) ?? shape).boundingBox.bounds;

    return {
      normal,
      // What cuts through a body goes far away from it
      origin: shape.boundingBox.center.map((value, index) =>
        Math.min(Math.max(value, min[index]), max[index]),
      ) as Point3,
    };
  }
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

function getState(items: TimelineStep<KernelState>[]): KernelState {
  return items.at(-1)?.state ?? INITIAL_STATE;
}

function isOtherDocument(features: Feature[]): boolean {
  return steps.at(0)?.feature.id !== features.at(0)?.id;
}

function meshBodies(
  bodies: ReadonlyMap<string, AnyShape>,
  features: Feature[],
): Body[] {
  return [...bodies].map(([id, shape], index) => {
    showProgress({
      index,
      kind: 'body',
      name: getBodyName(features, id),
      total: bodies.size,
    });
    return { ...meshShape(shape), id };
  });
}

function showProgress(progress: Progress): void {
  self.postMessage({ progress } satisfies KernelResponse);
}

/** What is opened is shown before it is built, when the browser has kept its bodies. */
async function showSavedModel(
  features: Feature[],
  draftId?: string,
): Promise<void> {
  const preview =
    draftId === undefined && isOtherDocument(features)
      ? await savedModels.get(encodeShapes(features))
      : undefined;

  if (preview) {
    self.postMessage({ preview } satisfies KernelResponse);
  }
}

async function updateSteps(features: Feature[]): Promise<void> {
  const previousSteps = steps;
  steps = await rebuildTimeline(
    features,
    previousSteps,
    INITIAL_STATE,
    async (state, feature) => {
      showProgress({
        index: features.indexOf(feature),
        kind: 'step',
        name: feature.name,
        total: features.length,
      });
      return applyFeature(state, feature);
    },
    getErrorMessage,
  );
  deleteUnusedShapes(previousSteps, steps);
}
