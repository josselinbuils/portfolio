import { Deferred } from '@josselinbuils/utils/Deferred';

import {
  getDownloadBytes,
  getDownloadFailure,
} from '@/apps/shared/utils/loadFile';
import { createGUID } from '@/platform/utils/createGUID';

// A type-only import, otherwise the worker also runs in the page
import type { VisionHandlers, VisionResponse } from './visionWorker';

import {
  type Revision,
  type ToolListenerData,
} from '../../../../types/ToolDescriptor';
import { getCanvasContext } from '../../../../utils/getCanvasContext';
import { type Selection } from '../../../selection/useSelectionStore';
import { toPath } from '../../../selection/utils/toPath';
import { type ObjectPoint, useObjectStore } from '../../useObjectStore';
import { computeCrop, type Rect } from './helpers/computeCrop';
import { type DepthMap, getDepthSize } from './helpers/depth';
import {
  type Backend,
  MODEL_CACHE,
  modelFiles,
  type ModelName,
} from './modelFiles';

const ENCODER_SIZE = 1024;
const FILL_SIZE = 512;

/** So that it takes a few seconds with a graphics card, about a minute without. */
const ENLARGED_PIXELS_MAX: Record<Backend, number> = {
  wasm: 1_000_000,
  webgpu: 2_100_000,
};

/** The user refused or cancelled the download, or closed the app. */
export class VisionStoppedError extends Error {}

const calls = new Map<string, Deferred<any>>();
let backend: Backend | undefined;
let consent: Deferred<void> | undefined;
let encodedRevision: Revision | undefined;
let loadedModels = new Set<ModelName>();
let worker: undefined | Worker;

export function acceptDownload(): void {
  consent?.resolve();
}

/** Returns the image twice as large. */
export async function enlarge(
  mainCanvas: HTMLCanvasElement,
): Promise<ImageData> {
  const { height, width } = mainCanvas;

  return call(
    'enlarge',
    getCanvasContext(mainCanvas).getImageData(0, 0, width, height),
  );
}

/** Returns how close each part of the image is. */
export async function estimateDepth(
  mainCanvas: HTMLCanvasElement,
): Promise<DepthMap> {
  const { height, width } = mainCanvas;
  const size = getDepthSize(width, height);

  return call(
    'estimateDepth',
    readPixels(
      mainCanvas,
      { height, width, x: 0, y: 0 },
      size.width,
      size.height,
    ),
  );
}

/**
 * Returns what to draw on the crop to fill the selection, slightly enlarged to
 * cover its edges.
 */
export async function fillHole(
  mainCanvas: HTMLCanvasElement,
  selection: Selection,
): Promise<{ crop: Rect; patch: HTMLCanvasElement }> {
  const crop = computeCrop(selection, mainCanvas, FILL_SIZE);
  const pixels = readPixels(mainCanvas, crop, FILL_SIZE, FILL_SIZE);
  const patch = createCanvas(FILL_SIZE, FILL_SIZE);
  const context = getCanvasContext(patch);
  const path = toPath(selection);
  const margin =
    Math.max(mainCanvas.width, mainCanvas.height) / 256 +
    (3 * crop.width) / FILL_SIZE;

  context.scale(FILL_SIZE / crop.width, FILL_SIZE / crop.height);
  context.translate(-crop.x, -crop.y);
  context.lineJoin = 'round';
  context.lineWidth = margin * 2;
  context.fill(path);
  context.stroke(path);

  const hole = context.getImageData(0, 0, FILL_SIZE, FILL_SIZE);

  for (let i = 3; i < hole.data.length; i += 4) {
    pixels.data[i] = hole.data[i];
  }

  context.putImageData(await call('fill', pixels), 0, 0);

  return { crop, patch };
}

/** Largest number of pixels that this device can enlarge. */
export async function getEnlargedPixelsMax(): Promise<number> {
  backend ??= await detectBackend();

  return ENLARGED_PIXELS_MAX[backend];
}

/** Returns the mask of the object under the points, in canvas pixels. */
export async function segment(
  { getRevision, mainCanvas }: ToolListenerData,
  points: ObjectPoint[],
): Promise<Uint8Array> {
  const { height, width } = mainCanvas;
  const revision = getRevision();
  const scale = ENCODER_SIZE / Math.max(height, width);

  if (revision !== encodedRevision) {
    await call(
      'encode',
      readPixels(
        mainCanvas,
        { height, width, x: 0, y: 0 },
        Math.max(1, Math.round(width * scale)),
        Math.max(1, Math.round(height * scale)),
      ),
    );
    encodedRevision = revision;
  }

  return call('segment', points, scale, width, height);
}

/** Loads the models, after asking the user when they must be downloaded. */
export async function startVision(models: ModelName[]): Promise<void> {
  try {
    await load(models.filter((model) => !loadedModels.has(model)));
  } catch (error) {
    stop(error as Error);
    throw error;
  }
}

export function stopVision(): void {
  stop(new VisionStoppedError());
}

async function call<Name extends keyof VisionHandlers>(
  name: Name,
  ...args: Parameters<VisionHandlers[Name]>
): Promise<Awaited<ReturnType<VisionHandlers[Name]>>> {
  const deferred = new Deferred<Awaited<ReturnType<VisionHandlers[Name]>>>();
  const uuid = createGUID();

  calls.set(uuid, deferred);
  worker!.postMessage({ args, name, uuid });

  return deferred.promise;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');

  canvas.height = height;
  canvas.width = width;

  return canvas;
}

function createWorker(): Worker {
  const newWorker = new Worker(new URL('./visionWorker.ts', import.meta.url), {
    type: 'module',
  });

  newWorker.addEventListener('error', () =>
    stop(new Error(getDownloadFailure())),
  );
  newWorker.addEventListener('message', handleMessage);

  return newWorker;
}

async function detectBackend(): Promise<Backend> {
  // Not available in every browser, whatever its type says
  const gpu = navigator.gpu as GPU | undefined;
  const adapter = await gpu?.requestAdapter().catch(() => null);

  return adapter?.features.has('shader-f16') ? 'webgpu' : 'wasm';
}

function handleMessage({ data }: MessageEvent<VisionResponse>): void {
  if (data.type === 'progress') {
    useObjectStore.setState(({ downloadedBytes }) => ({
      downloadedBytes: downloadedBytes + data.bytes,
    }));
    return;
  }

  if (data.type === 'advance') {
    useObjectStore.setState({ ratio: data.ratio });
    return;
  }

  if (data.type === 'result') {
    calls.get(data.uuid)?.resolve(data.result);
    calls.delete(data.uuid);
    return;
  }

  // The next try uses the processor when the graphics card fails
  if (data.type === 'failure' && backend === 'webgpu') {
    backend = 'wasm';
  }
  stop(new Error(data.message));
}

async function load(models: ModelName[]): Promise<void> {
  if (models.length === 0) {
    return;
  }

  backend ??= await detectBackend();

  const cache = await caches.open(MODEL_CACHE);
  const files = modelFiles[backend];
  let downloadSize = 0;

  for (const file of [files.runtime, ...models.map((model) => files[model])]) {
    if (!(await cache.match(file.url))) {
      downloadSize += getDownloadBytes(file);
    }
  }

  useObjectStore.setState({ downloadedBytes: 0, downloadSize });

  if (downloadSize > 0) {
    consent = new Deferred();
    useObjectStore.setState({ status: 'consent' });
    await consent.promise;
  }

  useObjectStore.setState({ status: 'loading' });
  worker ??= createWorker();
  await call('load', backend, files, models);
  models.forEach((model) => loadedModels.add(model));
}

function readPixels(
  canvas: HTMLCanvasElement,
  { height, width, x, y }: Rect,
  outputWidth: number,
  outputHeight: number,
): ImageData {
  const context = getCanvasContext(createCanvas(outputWidth, outputHeight));

  // The models do not know transparency
  context.fillStyle = '#fff';
  context.fillRect(0, 0, outputWidth, outputHeight);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    canvas,
    x,
    y,
    width,
    height,
    0,
    0,
    outputWidth,
    outputHeight,
  );

  return context.getImageData(0, 0, outputWidth, outputHeight);
}

function stop(error: Error): void {
  worker?.terminate();
  consent?.reject(error);
  calls.forEach(({ reject }) => reject(error));
  calls.clear();
  consent = undefined;
  encodedRevision = undefined;
  loadedModels = new Set();
  worker = undefined;
}
