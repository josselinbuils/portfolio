import { MAX_DEPTH_MM } from '../../constants';

/**
 * Distance to the outside of the body for each voxel, 255 being the longest one.
 * `coverage` is the part of each voxel in the body, from 0 to 1.
 */
export function computeDepth(
  coverage: Float32Array,
  [width, height, depth]: number[],
  [spacingX, spacingY, spacingZ]: number[],
): Uint8Array<ArrayBuffer> {
  const sliceSize = width * height;
  // Partly covered voxels avoid steps
  const distances = coverage.map((value) =>
    value === 1 ? Infinity : (value - 0.5) * spacingX,
  );
  const neighbours: number[][] = [];

  // Those before a voxel, then the opposite ones on the way back
  for (let z = -1; z <= 0; z++) {
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        if (z < 0 || y < 0 || (y === 0 && x < 0)) {
          const cost = Math.hypot(x * spacingX, y * spacingY, z * spacingZ);
          neighbours.push([x, y, z, cost]);
        }
      }
    }
  }

  for (const direction of [1, -1]) {
    for (let k = 0; k < distances.length; k++) {
      const i = direction === 1 ? k : distances.length - 1 - k;
      let distance = distances[i];

      if (coverage[i] < 1) {
        continue;
      }

      const x = i % width;
      const y = Math.floor(i / width) % height;
      const z = Math.floor(i / sliceSize);

      for (const [dx, dy, dz, cost] of neighbours) {
        const nx = x + dx * direction;
        const ny = y + dy * direction;
        const nz = z + dz * direction;

        // The ends of the scan are cuts, not skin
        if (
          nx >= 0 &&
          nx < width &&
          ny >= 0 &&
          ny < height &&
          nz >= 0 &&
          nz < depth
        ) {
          distance = Math.min(
            distance,
            distances[nz * sliceSize + ny * width + nx] + cost,
          );
        }
      }
      distances[i] = distance;
    }
  }

  return new Uint8Array(
    Uint8ClampedArray.from(
      distances,
      (distance) => (distance / MAX_DEPTH_MM) * 255,
    ).buffer,
  );
}
