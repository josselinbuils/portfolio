/** How much each pixel is a part of what is traced, from 0 to 1. */
export type Field = { height: number; values: Float32Array; width: number };

/** What an `ImageData` holds. */
export type Pixels = {
  /** Red, green, blue and alpha of each one, row by row. */
  data: Uint8ClampedArray;
  height: number;
  width: number;
};

/** Below it, a pixel lets something be seen through it. */
const ALPHA_OPAQUE = 250;
/** Smooths the steps of the pixels. Its sum is 1. */
const BLUR = [0.06, 0.24, 0.4, 0.24, 0.06];
/** Difference with the background from which a pixel is not a part of it, 1 being the one of black and white. */
const DIFFERENCE_MIN = 0.25;
/** Part of the pixels that makes a picture transparent. */
const TRANSPARENT_RATIO = 1e-3;

/** What is not transparent or, when nothing is, what does not have the color of the sides of the picture. */
export function createField({ data, height, width }: Pixels): Field {
  const count = width * height;
  const values = new Float32Array(count);
  let transparentCount = 0;

  for (let index = 0; index < count; index++) {
    const alpha = data[4 * index + 3];
    values[index] = alpha / 255;
    transparentCount += alpha < ALPHA_OPAQUE ? 1 : 0;
  }
  if (transparentCount < TRANSPARENT_RATIO * count) {
    const background = getBackground({ data, height, width });

    for (let index = 0; index < count; index++) {
      const difference =
        Math.hypot(
          ...background.map(
            (value, channel) => data[4 * index + channel] - value,
          ),
        ) /
        (255 * Math.sqrt(background.length));

      values[index] = Math.min(difference / DIFFERENCE_MIN, 1);
    }
  }
  return { height, values: blur(values, width, height), width };
}

function blur(
  values: Float32Array,
  width: number,
  height: number,
): Float32Array {
  const reach = (BLUR.length - 1) / 2;
  const blurAlong = (source: Float32Array, isHorizontal: boolean) =>
    source.map((_, index) => {
      const x = index % width;
      const y = (index - x) / width;

      return BLUR.reduce((sum, weight, position) => {
        const offset = position - reach;
        const [otherX, otherY] = isHorizontal
          ? [x + offset, y]
          : [x, y + offset];
        // What is out of the picture is transparent
        const isIn =
          otherX >= 0 && otherX < width && otherY >= 0 && otherY < height;

        return isIn ? sum + weight * source[otherY * width + otherX] : sum;
      }, 0);
    });

  return blurAlong(blurAlong(values, true), false);
}

/** Median color of the sides: a part of the subject may touch them. */
function getBackground({ data, height, width }: Pixels): number[] {
  const indexes = [
    ...Array.from({ length: width }, (_, x) => [x, (height - 1) * width + x]),
    ...Array.from({ length: height }, (_, y) => [
      y * width,
      (y + 1) * width - 1,
    ]),
  ].flat();

  return [0, 1, 2].map(
    (channel) =>
      indexes.map((index) => data[4 * index + channel]).sort((a, b) => a - b)[
        Math.floor(indexes.length / 2)
      ],
  );
}
