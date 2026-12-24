import { AIR_HU } from '../constants';
import {
  analyzeVolume,
  type VolumeAnalysis,
  type VolumeDescription,
} from './helpers/analyzeVolume';
import { encodeHalfFloat } from './helpers/encodeHalfFloat';

const SLICES_PER_MESSAGE = 16;

/** The description first, then all the slices. */
export type PrepareRequest =
  | VolumeDescription
  | {
      pixelData: Int16Array<ArrayBuffer>;
      rescaleIntercept: number;
      rescaleSlope: number;
    };

export type PrepareResponse =
  | VolumeAnalysis
  | { firstSlice: number; slices: Uint16Array<ArrayBuffer> }
  | { progress: number };

let description: VolumeDescription;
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
    const analysis = analyzeVolume(volume, description, (progress) =>
      respond({ progress }),
    );
    sendSlices();
    respond(analysis, [analysis.depth.buffer, analysis.labels.buffer]);
  }
});

function respond(response: PrepareResponse, transfer: Transferable[] = []) {
  self.postMessage(response, { transfer });
}

function sendSlices(): void {
  const [width, height, depth] = description.dimensions;
  const sliceSize = width * height;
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
