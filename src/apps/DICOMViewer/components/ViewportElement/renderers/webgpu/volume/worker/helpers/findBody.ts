import { createMask } from './createMask';
import { fillComponent } from './fillComponent';
import { spread } from './spread';

/** Between the air or the foams and the fat. */
export const BODY_HU = -350;
/** In voxels. The table touches the patient by a thinner seam. */
const OPENING_RADII = [1, 1, 1];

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
  const body = hasTable(dense, patient, dimensions, queue) ? patient : dense;

  fillHoles(body, dimensions, queue);

  return body;
}

/** Fills what no path in a slice joins to the outside. */
function fillHoles(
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

function findLargestPart(
  dense: Uint8Array,
  dimensions: number[],
  queue: Int32Array,
): Uint8Array {
  const parts = dense.slice();
  spread(parts, dimensions, 0, OPENING_RADII);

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
    spread(largest, dimensions, 1, OPENING_RADII);
  }
  return largest;
}

/** Only a table goes through the whole scan beside the patient. */
function hasTable(
  dense: Uint8Array,
  patient: Uint8Array,
  dimensions: number[],
  queue: Int32Array,
): boolean {
  const others = createMask(
    dense.length,
    (i) => dense[i] === 1 && patient[i] === 0,
  );
  const sliceSize = dimensions[0] * dimensions[1];

  for (let i = 0; i < sliceSize; i++) {
    if (others[i] === 1) {
      const part = fillComponent(others, dimensions, i, 2, queue);

      if (part.some((voxel) => voxel >= others.length - sliceSize)) {
        return true;
      }
    }
  }
  return false;
}
