import { blur } from './createLabel';
import { createMask } from './createMask';
import { fillComponent } from './fillComponent';
import { getEigenvalues } from './getEigenvalues';
import { spread } from './spread';

export const DENSE_HU = 350;
/** Part of the tubes denser than nearly all the rest. It is lower with bones only. */
const MIN_BRIGHT_RATIO = 0.17;
const MIN_TUBE_VOXELS = 500;
const MIN_VOXELS = 20;

/**
 * Finds the arteries that were filled with a product as dense as the bones, from
 * their shape. Most scans have none.
 */
export function findArteries(
  density: Int16Array,
  dimensions: number[],
  voxelSpacing: number[],
): Uint8Array | undefined {
  const dense: number[] = [];

  for (let i = 0; i < density.length; i++) {
    if (density[i] > DENSE_HU) {
      dense.push(i);
    }
  }

  const isTube = createTubeFilter(density, dimensions, voxelSpacing);
  const tubes = new Set(dense.filter(isTube));
  const otherDensities = dense
    .filter((i) => !tubes.has(i))
    .map((i) => density[i])
    .sort((a, b) => a - b);
  const brightHU =
    otherDensities[Math.floor(otherDensities.length * 0.95)] ?? DENSE_HU;
  const brightTubes = [...tubes].filter((i) => density[i] > brightHU);

  if (
    tubes.size < MIN_TUBE_VOXELS ||
    brightTubes.length < tubes.size * MIN_BRIGHT_RATIO
  ) {
    return undefined;
  }

  const arteries = new Uint8Array(density.length);
  const candidates = createMask(
    density.length,
    (i) => density[i] > brightHU || tubes.has(i),
  );
  const queue = new Int32Array(dense.length);

  for (const first of brightTubes) {
    if (candidates[first] === 1) {
      const part = fillComponent(candidates, dimensions, first, 2, queue);

      if (part.length >= MIN_VOXELS) {
        part.forEach((i) => {
          arteries[i] = 1;
        });
      }
    }
  }
  // The large ones are not dense or thin enough in their whole width
  spread(arteries, dimensions, 1, [1, 1, 1]);

  return createMask(
    density.length,
    (i) => arteries[i] === 1 && density[i] > DENSE_HU,
  );
}

/**
 * In a tube, the density falls quickly in two directions and hardly in the third
 * one: these are the eigenvalues of its second derivatives.
 */
function createTubeFilter(
  density: Int16Array,
  dimensions: number[],
  voxelSpacing: number[],
): (voxel: number) => boolean {
  const [width, height, depth] = dimensions;
  const smoothDensity = density.slice();
  blur(smoothDensity, dimensions);

  const minSpacing = Math.min(...voxelSpacing);
  const axes = [1, width, width * height].map((stride, axis) => ({
    scale: minSpacing / voxelSpacing[axis] / 2,
    stride,
  }));

  return (i) => {
    const x = i % width;
    const y = Math.floor(i / width) % height;
    const z = Math.floor(i / width / height);

    if (Math.min(x, y, z, width - 1 - x, height - 1 - y, depth - 1 - z) < 2) {
      return false;
    }

    // Second derivative along two axes, from a step on each side
    const derive = (a: number, b: number) => {
      const [first, second] = [axes[a], axes[b]];
      return (
        (smoothDensity[i + first.stride + second.stride] +
          smoothDensity[i - first.stride - second.stride] -
          smoothDensity[i + first.stride - second.stride] -
          smoothDensity[i - first.stride + second.stride]) *
        first.scale *
        second.scale
      );
    };
    const [min, middle, max] = getEigenvalues(
      derive(0, 0),
      derive(1, 1),
      derive(2, 2),
      derive(0, 1),
      derive(0, 2),
      derive(1, 2),
    );

    return (
      middle < -0.03 * (density[i] + 1000) &&
      middle < 0.45 * min &&
      Math.abs(max) < -0.5 * middle
    );
  };
}
