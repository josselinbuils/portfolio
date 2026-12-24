import { MAX_DEPTH_MM } from '../../constants';
import { blur } from './createLabel';
import { createMask } from './createMask';
import { fillComponent } from './fillComponent';

/** Blood and kidneys, once brightened by an injected contrast product. */
const BLOOD_HU = 133;
/** The product that a patient drinks is denser: beyond, it is the gut. */
const MAX_BLOOD_HU = 190;
/** Closer to the skin, it is cartilage. */
const MIN_DEPTH = (18 / MAX_DEPTH_MM) * 255;
const MIN_VOXELS = 500;

/**
 * Finds the vessels and the organs that hold a contrast product, from the mean
 * density of the voxels.
 */
export function findBlood(
  density: Int16Array,
  dimensions: number[],
  boneLabel: Uint8Array,
  getDepth: (voxel: number) => number,
): Uint8Array {
  const smoothDensity = new Uint8Array(new Uint8ClampedArray(density).buffer);
  blur(smoothDensity, dimensions);

  const candidates = createMask(
    density.length,
    (i) =>
      smoothDensity[i] > BLOOD_HU &&
      boneLabel[i] < 40 &&
      getDepth(i) > MIN_DEPTH,
  );
  const blood = new Uint8Array(density.length);
  const queue = new Int32Array(density.length);

  for (let first = 0; first < candidates.length; first++) {
    if (candidates[first] !== 1) {
      continue;
    }

    const part = fillComponent(candidates, dimensions, first, 2, queue);

    if (part.length < MIN_VOXELS) {
      continue;
    }

    const values = Uint8Array.from(part, (i) => smoothDensity[i]).sort();

    if (values[Math.floor(values.length * 0.95)] < MAX_BLOOD_HU) {
      part.forEach((i) => {
        blood[i] = 1;
      });
    }
  }
  return blood;
}
