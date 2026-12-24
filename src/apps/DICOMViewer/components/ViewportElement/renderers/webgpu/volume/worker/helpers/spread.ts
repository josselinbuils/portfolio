/**
 * Gives a value to the voxels that have it in the box around them: dilates a mask
 * with 1, erodes it with 0. There is nothing outside the volume.
 */
export function spread(
  mask: Uint8Array,
  dimensions: number[],
  value: 0 | 1,
  radii: number[],
): void {
  let stride = 1;

  dimensions.forEach((length, axis) => {
    const radius = radii[axis];
    // Since the last voxel with the value on each line
    const distances = new Uint8Array(stride);

    for (let start = 0; start < mask.length; start += stride * length) {
      distances.fill(value === 0 ? 0 : 255);

      for (let i = 0; i < length + radius; i++) {
        const current = start + i * stride;
        const target = current - radius * stride;

        for (let line = 0; line < stride; line++) {
          const hasValue =
            i < length ? mask[current + line] === value : value === 0;
          const distance = hasValue ? 0 : Math.min(distances[line] + 1, 255);
          distances[line] = distance;

          if (i >= radius) {
            mask[target + line] = distance <= radius * 2 ? value : 1 - value;
          }
        }
      }
    }
    stride *= length;
  });
}
