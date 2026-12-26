import { AIR_HU } from '../constants';
import { analyzeVolume, type VolumeAnalysis } from './helpers/analyzeVolume';
import { encodeHalfFloat } from './helpers/encodeHalfFloat';
import { type MRDescription, normalizeMR } from './helpers/normalizeMR';

const SLICES_PER_MESSAGE = 16;

/** The description first, then all the slices. */
export type PrepareRequest =
  | VolumeRequest
  | {
      pixelData: Int16Array<ArrayBuffer>;
      rescaleIntercept: number;
      rescaleSlope: number;
    };

export type PrepareResponse =
  | VolumeAnalysis
  | { firstSlice: number; slices: Uint16Array<ArrayBuffer> }
  | { progress: number };

type VolumeRequest = MRDescription & { hasDensities: boolean };

let description: VolumeRequest;
let offset = 0;
let volume: Int16Array;

self.addEventListener('message', ({ data }: MessageEvent<PrepareRequest>) => {
  if ('dimensions' in data) {
    description = data;
    volume = new Int16Array(data.dimensions.reduce((a, b) => a * b));
    return;
  }

  const { pixelData, rescaleIntercept, rescaleSlope } = data;

  for (let i = 0; i < pixelData.length; i++) {
    volume[offset + i] = Math.max(
      AIR_HU,
      pixelData[i] * rescaleSlope + rescaleIntercept,
    );
  }
  offset += pixelData.length;

  if (offset === volume.length) {
    const analysis = analyze();
    sendSlices();
    respond(analysis, [analysis.depth.buffer, analysis.labels.buffer]);
  }
});

function analyze(): VolumeAnalysis {
  const onProgress = (progress: number) => respond({ progress });

  if (description.hasDensities) {
    return analyzeVolume(volume, description, onProgress);
  }
  volume = normalizeMR(volume, description, onProgress);

  // No tissue is known
  return { depth: new Uint8Array(), labels: new Uint8Array() };
}

function respond(response: PrepareResponse, transfer: Transferable[] = []) {
  self.postMessage(response, { transfer });
}

function sendSlices(): void {
  const [width, height] = description.dimensions;
  const sliceSize = width * height;
  const depth = volume.length / sliceSize;
  const halfFloats = new Uint16Array(2 ** 16).map((_, i) =>
    encodeHalfFloat(i - 2 ** 15),
  );

  for (let z = 0; z < depth; z += SLICES_PER_MESSAGE) {
    const source = volume.subarray(
      z * sliceSize,
      (z + SLICES_PER_MESSAGE) * sliceSize,
    );
    const slices = new Uint16Array(source.length);

    for (let i = 0; i < source.length; i++) {
      slices[i] = halfFloats[source[i] + 2 ** 15];
    }
    respond({ firstSlice: z, slices }, [slices.buffer]);
    respond({ progress: 0.8 + (0.2 * z) / depth });
  }
}
