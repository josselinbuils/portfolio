import { AIR_HU } from '../../constants';
import { computeDepth } from './computeDepth';
import { createLabel } from './createLabel';
import { createMask } from './createMask';
import { DENSE_HU, findArteries } from './findArteries';
import { findBlood } from './findBlood';
import { BODY_HU, findBody } from './findBody';
import { findBones } from './findBones';
import { spread } from './spread';

const ARTERIES = { level: 0, minHU: DENSE_HU };
/** The noise hides the limit between the blood and the other organs. */
const BLOOD = { level: 1.7, minHU: 108 };

export type VolumeAnalysis = {
  /** Depth under the skin, a quarter of the resolution, a half along z. */
  depth: Uint8Array<ArrayBuffer>;
  /** Likelihoods of bone then blood for each voxel, half of the resolution. */
  labels: Uint8Array<ArrayBuffer>;
  /** Where the surface of the vessels is, if a contrast product shows them. */
  vessels?: {
    /** Of detail of the volume: the higher, the smoother. */
    level: number;
    minHU: number;
  };
};

export type VolumeDescription = {
  dimensions: number[];
  voxelSpacing: number[];
};

/** Finds the tissues of a scan, and turns what is around the body into air. */
export function analyzeVolume(
  volume: Int16Array,
  { dimensions, voxelSpacing }: VolumeDescription,
  onProgress?: (progress: number) => void,
): VolumeAnalysis {
  const [width, height] = dimensions;
  const halfDimensions = dimensions.map((length) => length >> 1);
  const [halfWidth, halfHeight, halfDepth] = halfDimensions;
  const density = computeMeanDensity(volume, dimensions, halfDimensions);
  const body = findBody(density, halfDimensions);

  // A margin keeps the natural border of the skin
  const surroundings = body.slice();
  spread(surroundings, halfDimensions, 1, [1, 1, 1]);

  for (let i = 0; i < volume.length; i++) {
    const x = Math.min((i % width) >> 1, halfWidth - 1);
    const y = Math.min((Math.floor(i / width) % height) >> 1, halfHeight - 1);
    const z = Math.min(Math.floor(i / width / height) >> 1, halfDepth - 1);

    if (surroundings[(z * halfHeight + y) * halfWidth + x] === 0) {
      volume[i] = AIR_HU;
    }
  }
  for (let i = 0; i < density.length; i++) {
    if (body[i] === 0) {
      density[i] = AIR_HU;
    }
  }
  onProgress?.(0.4);

  const [depthWidth, depthHeight, depthDepth] = [
    width >> 2,
    height >> 2,
    halfDepth,
  ];
  const depth = computeDepth(
    computeCoverage(volume, dimensions, body, halfDimensions),
    [depthWidth, depthHeight, depthDepth],
    voxelSpacing.map((spacing, axis) => spacing * (axis < 2 ? 4 : 2)),
  );
  onProgress?.(0.5);

  const bones = findBones(volume, dimensions);
  onProgress?.(0.75);

  const boneLabel = createLabel(bones, halfDimensions, [2, 2, 1]);
  const arteries = findArteries(density, halfDimensions, voxelSpacing);
  const blood =
    arteries ??
    findBlood(density, halfDimensions, boneLabel, (i) => {
      const x = Math.min((i % halfWidth) >> 1, depthWidth - 1);
      const y = Math.min(
        (Math.floor(i / halfWidth) % halfHeight) >> 1,
        depthHeight - 1,
      );
      const z = Math.floor(i / halfWidth / halfHeight);
      return depth[(z * depthHeight + y) * depthWidth + x];
    });
  const vessels = arteries ? ARTERIES : blood.includes(1) ? BLOOD : undefined;
  const bloodLabel = createLabel(blood, halfDimensions, [1, 1, 1]);
  const labels = new Uint8Array(blood.length * 2);

  for (let i = 0; i < blood.length; i++) {
    // Dense arteries look like bones
    labels[i * 2] = arteries
      ? Math.min(boneLabel[i], 255 - bloodLabel[i])
      : boneLabel[i];
    labels[i * 2 + 1] = bloodLabel[i];
  }

  return { depth, labels, vessels };
}

/** The part in the body of each voxel of the depth. */
function computeCoverage(
  volume: Int16Array,
  [width, height]: number[],
  body: Uint8Array,
  halfDimensions: number[],
): Float32Array {
  const [halfWidth, halfHeight, halfDepth] = halfDimensions;
  const coverageWidth = width >> 2;
  const coverageHeight = height >> 2;
  const coverage = new Float32Array(coverageWidth * coverageHeight * halfDepth);
  const outside = createMask(body.length, (i) => body[i] === 0);
  spread(outside, halfDimensions, 1, [1, 1, 1]);

  for (let i = 0; i < coverage.length; i++) {
    const x = i % coverageWidth;
    const y = Math.floor(i / coverageWidth) % coverageHeight;
    const z = Math.floor(i / coverageWidth / coverageHeight);
    let count = 0;

    for (let k = 0; k < 16; k++) {
      const voxelX = x * 4 + (k & 3);
      const voxelY = y * 4 + (k >> 2);
      const half = (z * halfHeight + (voxelY >> 1)) * halfWidth + (voxelX >> 1);

      // The lungs are in the body too, but not the air beside the skin
      if (
        outside[half] === 0 ||
        (body[half] === 1 &&
          volume[(z * 2 * height + voxelY) * width + voxelX] > BODY_HU)
      ) {
        count++;
      }
    }
    coverage[i] = count / 16;
  }
  return coverage;
}

function computeMeanDensity(
  volume: Int16Array,
  [width, height]: number[],
  [halfWidth, halfHeight, halfDepth]: number[],
): Int16Array {
  const density = new Int16Array(halfWidth * halfHeight * halfDepth);
  const sliceSize = width * height;

  for (let i = 0; i < density.length; i++) {
    const x = (i % halfWidth) * 2;
    const y = (Math.floor(i / halfWidth) % halfHeight) * 2;
    const z = Math.floor(i / halfWidth / halfHeight) * 2;
    const first = z * sliceSize + y * width + x;
    let sum = 0;

    for (const corner of [first, first + sliceSize]) {
      sum +=
        volume[corner] +
        volume[corner + 1] +
        volume[corner + width] +
        volume[corner + width + 1];
    }
    density[i] = sum / 8;
  }
  return density;
}
