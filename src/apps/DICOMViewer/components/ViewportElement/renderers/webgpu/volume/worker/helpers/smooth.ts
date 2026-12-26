/**
 * Averages each voxel with the ones in the box around it, twice. What changes near
 * a border goes on beyond it, unlike with `blur`: the borders keep their values.
 */
export function smooth(
  values: ArrayLike<number>,
  dimensions: number[],
  radii: number[],
): Float32Array {
  let source = Float32Array.from(values);
  let target = new Float32Array(source.length);

  for (let pass = 0; pass < 2; pass++) {
    let stride = 1;

    dimensions.forEach((length, axis) => {
      averageLines(source, target, { length, radius: radii[axis], stride });
      [source, target] = [target, source];
      stride *= length;
    });
  }
  return source;
}

function averageLines(
  source: Float32Array,
  target: Float32Array,
  { length, radius, stride }: Record<'length' | 'radius' | 'stride', number>,
): void {
  const last = length - 1;
  const sums = new Float64Array(stride);

  for (let start = 0; start < source.length; start += stride * length) {
    const add = (i: number, weight: number) => {
      const border = Math.min(Math.max(i, 0), last);
      const index = start + border * stride;
      // The same one out of the scan and in it
      const mirror = start + (border * 2 - i) * stride;

      for (let line = 0; line < stride; line++) {
        sums[line] +=
          weight *
          (i === border
            ? source[index + line]
            : 2 * source[index + line] - source[mirror + line]);
      }
    };
    sums.fill(0);

    for (let i = -radius; i <= radius; i++) {
      add(i, 1);
    }
    for (let i = 0; i < length; i++) {
      for (let line = 0; line < stride; line++) {
        target[start + i * stride + line] = sums[line] / (radius * 2 + 1);
      }
      add(i + radius + 1, 1);
      add(i - radius, -1);
    }
  }
}
