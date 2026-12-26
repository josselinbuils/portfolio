import { AIR_HU } from '../../constants';
import { type VolumeDescription } from './analyzeVolume';
import { createMask } from './createMask';
import { fillHoles, findLargestPart } from './findBody';
import { smooth } from './smooth';
import { spread } from './spread';

/** The window of the slices in the 3D views. */
const BLACK_HU = -160;
const WHITE_HU = 240;
/** Same value as in surfaces.wgsl. */
const SKIN_HU = -250;
/** Per unit. Far around the skin for a smooth surface, but not into the greys. */
const INNER_SLOPE_HU = 200;
const OUTER_SLOPE_HU = 60;

// In units of the shaders: 1 mm of a head is about 2
const MAX_DISTANCE = 60;
/** The details of the skin that are smaller are noise. */
const SKIN_RADIUS = 3.6;

export type MRDescription = VolumeDescription & {
  /** More than one if slices are added between the frames. */
  slicesPerFrame: number;
};

/** Of a slice, `inward` being the way to the next line, further from the border. */
type Line = Record<'first' | 'inward' | 'length' | 'step', number>;

/**
 * Half of the limit that best parts the histogram in two (Otsu's method), as the
 * skin is dimmer than what it holds.
 */
export function getTissueThreshold(values: Float32Array): number {
  const histogram = getHistogram(values);
  const total = values.length;
  const sum = histogram.reduce((acc, count, value) => acc + count * value, 0);
  let bestVariance = 0;
  let count = 0;
  // The best limits, when no voxel has the values between two of them
  let first = 0;
  let last = 0;
  let partialSum = 0;

  histogram.forEach((valueCount, value) => {
    count += valueCount;
    partialSum += valueCount * value;

    const variance =
      (sum * count - partialSum * total) ** 2 / (count * (total - count));

    if (variance > bestVariance) {
      bestVariance = variance;
      first = value;
    }
    if (variance === bestVariance) {
      last = value;
    }
  });
  return (first + last) / 4;
}

/**
 * MR values have no unit: gives the ones of a CT scan to the skin and to the grey
 * levels, from the histogram, and turns what is around the body into air. The
 * slices are thick: adds `slicesPerFrame - 1` ones between two of them, that follow
 * the shape of the body.
 */
export function normalizeMR(
  volume: Int16Array,
  { dimensions, slicesPerFrame, voxelSpacing }: MRDescription,
  onProgress?: (progress: number) => void,
): Int16Array {
  const [width, height, depth] = dimensions;
  const sliceSize = width * height;
  const radii = voxelSpacing.map((spacing) =>
    Math.max(Math.round(SKIN_RADIUS / spacing), 1),
  );
  const values = smooth(volume, dimensions, radii);
  onProgress?.(0.2);

  const threshold = getTissueThreshold(values);
  const borders = getBorders(dimensions, radii);

  repeatBorders(
    [volume, values],
    sliceSize,
    borders,
    (voxel) => volume[voxel] <= threshold,
  );

  const body = findBody(
    createMask(values.length, (i) => values[i] > threshold),
    dimensions,
    [radii[0], radii[1], 0],
    borders,
  );
  onProgress?.(0.5);

  const white = getPercentile(volume, body, 0.99);
  const sliceDistances = smooth(
    getSliceDistances(body, dimensions, voxelSpacing, (from, to) => {
      const position = (values[from] - threshold) / (values[from] - values[to]);
      // Elsewhere, a hole was closed or a ghost removed
      return position >= 0 && position <= 1 ? position : 0.5;
    }),
    dimensions,
    radii,
  );
  // They are longer than the real ones where the skin leans over the slices
  const distances = sliceDistances.map((distance, i) => {
    const neighbour =
      i + sliceSize < volume.length ? i + sliceSize : i - sliceSize;
    const slope = (sliceDistances[neighbour] - distance) / voxelSpacing[2];
    return distance / Math.hypot(1, slope);
  });
  const result = new Int16Array(((depth - 1) * slicesPerFrame + 1) * sliceSize);

  for (let i = 0; i < result.length; i++) {
    const position = Math.floor(i / sliceSize) / slicesPerFrame;
    const frame = Math.min(Math.floor(position), depth - 2);
    const voxel = frame * sliceSize + (i % sliceSize);
    const next = voxel + sliceSize;
    const ratio = position - frame;

    const distance = mix(distances[voxel], distances[next], ratio);
    const slope = distance > 0 ? INNER_SLOPE_HU : OUTER_SLOPE_HU;
    const skin = SKIN_HU + distance * slope;
    const value = mix(volume[voxel], volume[next], ratio);
    const grey = BLACK_HU + (value / white) * (WHITE_HU - BLACK_HU);

    result[i] = Math.max(AIR_HU, Math.min(skin, grey));
  }
  return result;
}

/** Along the borders of each slice, what lies between two parts is in the body. */
function closeBorders(
  body: Uint8Array,
  [width, height]: number[],
  borders: Line[],
): void {
  for (let slice = 0; slice < body.length; slice += width * height) {
    for (const { first, length, step } of borders) {
      const line = Array.from(
        { length },
        (_, i) => body[slice + first + i * step],
      );
      const last = line.lastIndexOf(1);

      for (let i = line.indexOf(1); i < last; i++) {
        body[slice + first + i * step] = 1;
      }
    }
  }
}

/** `openingRadii` is the size of the holes to close, and of the ghosts to remove. */
function findBody(
  tissues: Uint8Array,
  dimensions: number[],
  openingRadii: number[],
  borders: Line[],
): Uint8Array {
  const queue = new Int32Array(tissues.length);
  // Across thick slices, it would break the ring of a skin parallel to them
  const body = findLargestPart(tissues, dimensions, queue, [1, 1, 0]);

  closeBorders(body, dimensions, borders);

  const closedBody = body.slice();
  spread(closedBody, dimensions, 1, openingRadii);
  fillHoles(closedBody, dimensions, queue);
  spread(closedBody, dimensions, 0, openingRadii);

  for (let i = 0; i < body.length; i++) {
    body[i] ||= closedBody[i];
  }
  return findLargestPart(body, dimensions, queue, openingRadii);
}

/** Those within a margin of the borders of a slice, the closest ones last. */
function getBorders(
  [width, height]: number[],
  [marginX, marginY]: number[],
): Line[] {
  const rows = Array.from({ length: marginY + 1 }, (_, i) => {
    const y = marginY - i;
    const row = { length: width, step: 1 };
    return [
      { ...row, first: y * width, inward: width },
      { ...row, first: (height - 1 - y) * width, inward: -width },
    ];
  });
  const columns = Array.from({ length: marginX + 1 }, (_, i) => {
    const x = marginX - i;
    const column = { length: height, step: width };
    return [
      { ...column, first: x, inward: 1 },
      { ...column, first: width - 1 - x, inward: -1 },
    ];
  });
  return [...rows, ...columns].flat();
}

function getHistogram(values: ArrayLike<number>, mask?: Uint8Array): number[] {
  const histogram = Array<number>(2 ** 15).fill(0);

  for (let i = 0; i < values.length; i++) {
    if (mask === undefined || mask[i] === 1) {
      const value = Math.max(Math.round(values[i]), 0);
      histogram[Math.min(value, histogram.length - 1)]++;
    }
  }
  return histogram;
}

function getPercentile(
  values: Int16Array,
  mask: Uint8Array,
  ratio: number,
): number {
  const histogram = getHistogram(values, mask);
  const total = histogram.reduce((a, b) => a + b);
  let count = 0;

  return histogram.findIndex((valueCount) => {
    count += valueCount;
    return count >= total * ratio;
  });
}

/**
 * To the skin in each slice, positive in the body. `getSkinPosition` tells where it
 * is between two voxels, from 0 to 1: whole voxels would make steps.
 */
function getSliceDistances(
  body: Uint8Array,
  [width, height]: number[],
  [spacingX, spacingY]: number[],
  getSkinPosition: (from: number, to: number) => number,
): Float32Array {
  const distances = new Float32Array(body.length).fill(MAX_DISTANCE);
  const neighbours = [
    [1, 0],
    [0, 1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => ({
    distance: Math.hypot(x * spacingX, y * spacingY),
    x,
    y,
  }));

  // From those before a voxel, then from the opposite ones on the way back
  for (const direction of [-1, 1]) {
    for (let k = 0; k < body.length; k++) {
      const i = direction === -1 ? k : body.length - 1 - k;
      const x = i % width;
      const y = Math.floor(i / width) % height;

      for (const neighbour of neighbours) {
        const nx = x + neighbour.x * direction;
        const ny = y + neighbour.y * direction;

        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const n = i + (neighbour.y * width + neighbour.x) * direction;
          const distance =
            body[n] === body[i]
              ? distances[n] + neighbour.distance
              : getSkinPosition(i, n) * neighbour.distance;

          distances[i] = Math.min(distances[i], distance);
        }
      }
    }
  }
  return distances.map((distance, i) => (body[i] === 1 ? distance : -distance));
}

function mix(a: number, b: number, ratio: number): number {
  return a + (b - a) * ratio;
}

/** Some scans have empty lines there: the body goes on instead of ending before. */
function repeatBorders(
  volumes: (Float32Array | Int16Array)[],
  sliceSize: number,
  borders: Line[],
  isEmpty: (voxel: number) => boolean,
): void {
  for (const { first, inward, length, step } of borders) {
    const voxels: number[] = [];

    for (let start = first; start < volumes[0].length; start += sliceSize) {
      for (let i = 0; i < length; i++) {
        voxels.push(start + i * step);
      }
    }
    if (voxels.every(isEmpty)) {
      for (const volume of volumes) {
        voxels.forEach((voxel) => {
          volume[voxel] = volume[voxel + inward];
        });
      }
    }
  }
}
