import { type Palette } from '../../../../../palettes';

type Pair = { delta: Rgb; first: Rgb; length: number; second: Rgb };

type Rgb = [number, number, number];

const BLOCKS_PER_CELL = 6;
const CELL_BLOCKS = { height: 3, width: 2 };
const CHANNEL_WEIGHTS: Rgb = [0.3, 0.5, 0.2];
const CLIPPED_SHARE = 0.015;
/** Bayer matrix. */
const DITHERING = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** How the blocks spread the error, and how close the colors of a cell are. */
const SETTINGS = {
  color: { contrastCost: 0.035, dithering: 0.85, saturation: 1.5 },
  grey: { contrastCost: 0.02, dithering: 0.7, saturation: 0 },
};

/**
 * Draws a picture with the blocks of the Minitel, in place: 2 × 3 blocks a
 * cell, with only two colors in each cell.
 */
export function encodeMosaic(
  { data, height, width }: Pick<ImageData, 'data' | 'height' | 'width'>,
  palette: Palette,
): void {
  const colors = Object.values(palette).map(parseColor);
  const isGrey = colors.every(([r, g, b]) => r === g && g === b);
  const { contrastCost, dithering, saturation } =
    SETTINGS[isGrey ? 'grey' : 'color'];
  const pairs = colors.flatMap((first, index) =>
    colors.slice(index + 1).map((second) => createPair(first, second)),
  );

  if (isGrey) {
    saturate(data, saturation);
  }
  stretchContrast(data);
  if (!isGrey) {
    saturate(data, saturation);
  }

  for (let cellY = 0; cellY < height; cellY += CELL_BLOCKS.height) {
    for (let cellX = 0; cellX < width; cellX += CELL_BLOCKS.width) {
      const blocks = Array.from({ length: BLOCKS_PER_CELL }, (_, index) => {
        const x = cellX + (index % CELL_BLOCKS.width);
        const y = cellY + Math.floor(index / CELL_BLOCKS.width);
        const offset = (y * width + x) * 4;
        const color: Rgb = [data[offset], data[offset + 1], data[offset + 2]];

        return { color, offset, x, y };
      });
      const { pair } = pairs.reduce<{ cost: number; pair: Pair }>(
        (best, candidate) => {
          const cost =
            blocks.reduce(
              (sum, { color }) => sum + getError(color, candidate),
              0,
            ) /
              BLOCKS_PER_CELL +
            contrastCost * candidate.length;

          return cost < best.cost ? { cost, pair: candidate } : best;
        },
        { cost: Infinity, pair: pairs[0] },
      );

      for (const { color, offset, x, y } of blocks) {
        const threshold =
          (DITHERING[y % 4][x % 4] / 16 - 0.47) * dithering + 0.5;
        const isSecond = getShare(color, pair) > threshold;

        data.set(isSecond ? pair.second : pair.first, offset);
      }
    }
  }
}

function createPair(first: Rgb, second: Rgb): Pair {
  const delta = second.map((value, index) => value - first[index]) as Rgb;

  return { delta, first, length: dot(delta, delta), second };
}

/** Product of two colors, weighted by what the eye sees of each channel. */
function dot(a: Rgb, b: Rgb): number {
  return CHANNEL_WEIGHTS.reduce(
    (sum, weight, index) => sum + weight * a[index] * b[index],
    0,
  );
}

/** Distance from a color to the mixes of the two colors of a pair. */
function getError(color: Rgb, pair: Pair): number {
  const share = getShare(color, pair);
  const difference = color.map(
    (value, index) => pair.first[index] + share * pair.delta[index] - value,
  ) as Rgb;

  return dot(difference, difference);
}

/** Share of the second color in the mix the closest to a color. */
function getShare(color: Rgb, { delta, first, length }: Pair): number {
  const difference = color.map((value, index) => value - first[index]) as Rgb;

  return Math.min(1, Math.max(0, dot(difference, delta) / length));
}

function parseColor(hexadecimal: string): Rgb {
  return [1, 3, 5].map((start) =>
    parseInt(hexadecimal.slice(start, start + 2), 16),
  ) as Rgb;
}

function saturate(data: Uint8ClampedArray, saturation: number): void {
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];

    for (let channel = i; channel < i + 3; channel++) {
      data[channel] = luma + (data[channel] - luma) * saturation;
    }
  }
}

/** Spreads every channel from 0 to 255, but for a few extreme pixels. */
function stretchContrast(data: Uint8ClampedArray): void {
  for (let channel = 0; channel < 3; channel++) {
    const values = data.filter((_, index) => index % 4 === channel).toSorted();
    const clipped = Math.floor(values.length * CLIPPED_SHARE);
    const min = values[clipped];
    const max = values[values.length - 1 - clipped];

    for (let i = channel; max > min && i < data.length; i += 4) {
      data[i] = ((data[i] - min) * 255) / (max - min);
    }
  }
}
