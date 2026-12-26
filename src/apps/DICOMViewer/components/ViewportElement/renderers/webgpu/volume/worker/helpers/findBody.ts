import { createMask } from './createMask';
import { fillComponent } from './fillComponent';
import { spread } from './spread';

/** Between the air or the foams and the fat. */
export const BODY_HU = -350;
/** In voxels. The table touches the patient by a thinner seam. */
const OPENING_RADII = [1, 1, 1];

/** Fills what no path in a slice joins to the outside. */
export function fillHoles(
  body: Uint8Array,
  [width, height, depth]: number[],
  queue: Int32Array,
): void {
  const sliceSize = width * height;

  for (let z = 0; z < depth; z++) {
    const slice = body.subarray(z * sliceSize, (z + 1) * sliceSize);

    for (let i = 0; i < sliceSize; i++) {
      const x = i % width;
      const isBorder =
        x === 0 || x === width - 1 || i < width || i >= sliceSize - width;

      if (isBorder && slice[i] === 0) {
        fillComponent(slice, [width, height, 1], i, 2, queue);
      }
    }
    for (let i = 0; i < sliceSize; i++) {
      slice[i] = slice[i] === 2 ? 0 : 1;
    }
  }
}

/**
 * Finds the body and what it holds, lungs included, from the mean density of the
 * voxels. The table of the scanner is left out.
 */
export function findBody(
  density: Int16Array,
  dimensions: number[],
): Uint8Array {
  const dense = createMask(density.length, (i) => density[i] > BODY_HU);
  const queue = new Int32Array(dense.length);
  const patient = findLargestPart(dense, dimensions, queue);
  const body = hasTable(dense, patient, dimensions) ? patient : dense;

  fillHoles(body, dimensions, queue);

  return body;
}

export function findLargestPart(
  dense: Uint8Array,
  dimensions: number[],
  queue: Int32Array,
  openingRadii = OPENING_RADII,
): Uint8Array {
  const parts = dense.slice();
  spread(parts, dimensions, 0, openingRadii);

  let first = 0;
  let size = 0;

  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === 1) {
      const part = fillComponent(parts, dimensions, i, 2, queue);

      if (part.length > size) {
        first = i;
        size = part.length;
      }
    }
  }

  const largest = new Uint8Array(dense.length);

  if (size > 0) {
    fillComponent(parts, dimensions, first, 3, queue).forEach((i) => {
      largest[i] = 1;
    });
    spread(largest, dimensions, 1, openingRadii);
  }
  return largest;
}

/** A table is beside the patient in each slice, sometimes in several pieces. */
function hasTable(
  dense: Uint8Array,
  patient: Uint8Array,
  [width, height, depth]: number[],
): boolean {
  const counts = new Uint32Array(depth);

  for (let i = 0; i < dense.length; i++) {
    if (dense[i] === 1 && patient[i] === 0) {
      counts[Math.floor(i / width / height)]++;
    }
  }
  return counts.every((count) => count > width / 4);
}
