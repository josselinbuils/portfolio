import { fillComponent } from './fillComponent';

const DENSE_HU = 245;
const MIN_VOXELS = 300;
/** What never gets denser is a contrast product. */
const PEAK_HU = 700;

/** Finds the bones, at half the resolution. */
export function findBones(
  volume: Int16Array,
  dimensions: number[],
): Uint8Array {
  const [width, height] = dimensions;
  const sliceSize = width * height;
  const halfWidth = width >> 1;
  const halfHeight = height >> 1;
  const halfDepth = dimensions[2] >> 1;
  const bones = new Uint8Array(halfWidth * halfHeight * halfDepth);
  const dense = new Uint8Array(volume.length);
  let denseCount = 0;

  for (let i = 0; i < volume.length; i++) {
    if (volume[i] > DENSE_HU) {
      dense[i] = 1;
      denseCount++;
    }
  }

  const queue = new Int32Array(denseCount);

  for (let first = 0; first < volume.length; first++) {
    if (dense[first] !== 1) {
      continue;
    }

    const part = fillComponent(dense, dimensions, first, 2, queue);

    if (part.length < MIN_VOXELS || !part.some((i) => volume[i] > PEAK_HU)) {
      continue;
    }
    for (const i of part) {
      const x = (i % width) >> 1;
      const y = Math.floor((i % sliceSize) / width) >> 1;
      const z = Math.floor(i / sliceSize) >> 1;

      if (x < halfWidth && y < halfHeight && z < halfDepth) {
        bones[(z * halfHeight + y) * halfWidth + x] = 1;
      }
    }
  }
  return bones;
}
