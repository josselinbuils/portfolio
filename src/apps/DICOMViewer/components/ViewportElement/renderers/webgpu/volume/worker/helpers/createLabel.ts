import { spread } from './spread';

/** Weights the neighbours by 1, 2, 1 along the three axes. */
export function blur(
  volume: Int16Array | Uint8Array,
  dimensions: number[],
): void {
  let stride = 1;

  for (const length of dimensions) {
    const previous = new Int16Array(stride);

    for (let start = 0; start < volume.length; start += stride * length) {
      previous.fill(0);

      for (let i = 0; i < length; i++) {
        const isLast = i === length - 1;

        for (let line = 0; line < stride; line++) {
          const index = start + i * stride + line;
          const current = volume[index];
          const next = isLast ? 0 : volume[index + stride];
          volume[index] = (previous[line] + 2 * current + next) >> 2;
          previous[line] = current;
        }
      }
    }
    stride *= length;
  }
}

/**
 * Turns a mask into a likelihood that covers the whole tissue and fades around
 * it: half of the maximum lies `radii` voxels out of the mask.
 */
export function createLabel(
  mask: Uint8Array,
  dimensions: number[],
  radii: number[],
): Uint8Array {
  const label = mask.slice();
  spread(label, dimensions, 1, radii);

  for (let i = 0; i < label.length; i++) {
    label[i] *= 255;
  }
  blur(label, dimensions);

  return label;
}
