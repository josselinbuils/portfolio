import { env, InferenceSession, Tensor } from 'onnxruntime-web/webgpu';

import { DownloadError, loadFile } from '@/apps/shared/utils/loadFile';

import { type ObjectPoint } from '../../useObjectStore';
import { type DepthMap } from './helpers/depth';
import { enlarge } from './helpers/enlarge';
import { pickMask, upscaleMask } from './helpers/slimSam';
import { toPixelValues } from './helpers/toPixelValues';
import {
  type Backend,
  MODEL_CACHE,
  type ModelFiles,
  type ModelName,
} from './modelFiles';

export type VisionHandlers = typeof handlers;

export type VisionResponse =
  | { bytes: number; type: 'progress' }
  | { message: string; type: 'download-failure' | 'failure' }
  | { ratio: number; type: 'advance' }
  | { result: any; type: 'result'; uuid: string };

type VisionRequest = {
  args: unknown[];
  name: keyof VisionHandlers;
  uuid: string;
};

const handlers = {
  encode,
  enlarge: async (image: ImageData) =>
    enlarge(sessions.upscaler, image, (ratio) =>
      respond({ ratio, type: 'advance' }),
    ),
  estimateDepth,
  fill,
  load,
  segment,
};
let embeddings: InferenceSession.OnnxValueMapType;
const sessions = {} as Record<ModelName, InferenceSession>;

self.addEventListener('message', ({ data }: MessageEvent<VisionRequest>) => {
  void handle(data);
});

async function encode(image: ImageData): Promise<void> {
  embeddings = await sessions.encoder.run({
    pixel_values: new Tensor(
      'float32',
      toPixelValues(image, 1024, 1024),
      [1, 3, 1024, 1024],
    ),
  });
}

async function estimateDepth(image: ImageData): Promise<DepthMap> {
  const { height, width } = image;
  const { predicted_depth: depth } = await sessions.depth.run({
    pixel_values: new Tensor('float32', toPixelValues(image), [
      1,
      3,
      height,
      width,
    ]),
  });

  return { data: depth.data as Float32Array, height, width };
}

/** Paints the pixels that have an alpha, the other ones being the context. */
async function fill(image: ImageData): Promise<ImageData> {
  const { data, height, width } = image;
  const size = width * height;
  const colors = new Uint8Array(size * 3);
  const mask = new Uint8Array(size);

  for (let i = 0; i < size; i++) {
    colors[i] = data[i * 4];
    colors[i + size] = data[i * 4 + 1];
    colors[i + size * 2] = data[i * 4 + 2];
    mask[i] = data[i * 4 + 3] > 0 ? 0 : 255;
  }

  const { result } = await sessions.inpainter.run({
    image: new Tensor('uint8', colors, [1, 3, height, width]),
    mask: new Tensor('uint8', mask, [1, 1, height, width]),
  });
  const filled = result.data as Uint8Array;

  for (let i = 0; i < size; i++) {
    data[i * 4] = filled[i];
    data[i * 4 + 1] = filled[i + size];
    data[i * 4 + 2] = filled[i + size * 2];
  }
  return image;
}

async function handle({ args, name, uuid }: VisionRequest): Promise<void> {
  try {
    const handler = handlers[name] as (...args: unknown[]) => Promise<unknown>;

    respond({ result: await handler(...args), type: 'result', uuid });
  } catch (error) {
    if (error instanceof DownloadError) {
      respond({ message: error.message, type: 'download-failure' });
    } else {
      console.error(error);
      respond({
        message: 'This device could not run the models.',
        type: 'failure',
      });
    }
  }
}

async function load(
  backend: Backend,
  files: ModelFiles,
  models: ModelName[],
): Promise<void> {
  const [runtime, ...contents] = await Promise.all(
    (['runtime', ...models] as const).map((name) =>
      loadFile(files[name], MODEL_CACHE, (bytes) =>
        respond({ bytes, type: 'progress' }),
      ),
    ),
  );
  const options = {
    executionProviders: [backend],
    logSeverityLevel: 3,
  } satisfies InferenceSession.SessionOptions;

  env.wasm.numThreads = 1;
  env.wasm.wasmBinary = runtime;

  for (const [index, model] of models.entries()) {
    sessions[model] = await InferenceSession.create(contents[index], options);
  }
  env.wasm.wasmBinary = undefined;
}

function respond(response: VisionResponse): void {
  self.postMessage(response);
}

async function segment(
  points: ObjectPoint[],
  scale: number,
  width: number,
  height: number,
): Promise<Uint8Array> {
  const { iou_scores: scores, pred_masks: masks } = await sessions.decoder.run({
    ...embeddings,
    input_labels: new Tensor(
      'int64',
      points.map(({ label }) => BigInt(label)),
      [1, 1, points.length],
    ),
    input_points: new Tensor(
      'float32',
      points.flatMap(({ x, y }) => [x * scale, y * scale]),
      [1, 1, points.length, 2],
    ),
  });
  const mask = pickMask(
    masks.data as Float32Array,
    scores.data as Float32Array,
    points,
    scale,
  );

  return upscaleMask(mask, scale, width, height);
}
