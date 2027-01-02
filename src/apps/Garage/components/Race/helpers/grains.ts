import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
} from 'three';

import { createRandom } from '@/apps/shared/utils/createRandom';

/** What the surface of a material looks like from close. */
export type Grain = {
  createTexture: () => DataTexture;
  /** How much its slopes turn what it reflects. */
  relief: number;
  /** What the texture shows, in metres: the wood goes along the first one. */
  size: Point;
  /** How much its color changes, from none to one. */
  tone: number;
};

/** From 0 to 1, on a square of one that repeats. */
type Field = (x: number, y: number) => number;

type Point = [x: number, y: number];

/** Where most of the light comes from: the windscreen and the windows. */
export const GRAIN_LIGHT: [number, number, number] = [0.3, 0.4, 0.5];
const TEXTURE_SIZE = 256;

const createCloth = createTexture((random) => {
  const count = 32;
  const threads = Array.from({ length: 2 * count }, random);
  const fibres = createNoise(random, 128);

  return (x, y) => {
    const column = Math.floor(x * count);
    const row = Math.floor(y * count);
    const isAcross = (column + row) % 2 === 0;
    const along = (isAcross ? y : x) * count;
    const over = Math.sin(Math.PI * (along % 1));

    return (
      0.45 * over +
      0.3 * threads[isAcross ? column : count + row] +
      0.25 * fibres(x, y)
    );
  };
});
const createFelt = createTexture((random) => {
  const fine = createNoise(random, 128);
  const large = createNoise(random, 24);

  return (x, y) => 0.75 * fine(x, y) + 0.25 * large(x, y);
});
const createPebbles = createTexture((random) => createCells(random, 24));
const createSand = createTexture((random) => createCells(random, 48));
const createSkin = createTexture((random) => {
  const cells = createCells(random, 20);
  const folds = createNoise(random, 10);

  return (x, y) => 0.75 * cells(x, y) + 0.25 * folds(x, y);
});
const createVeins = createTexture((random) => {
  const fine = createNoise(random, 4, 128);
  const pores = createNoise(random, 12, 64);
  const wave = createNoise(random, 2, 4);
  const wide = createNoise(random, 1, 14);

  return (x, y) => {
    const at = y + 0.05 * wave(x, y);
    return 0.35 * fine(x, at) + 0.25 * pores(x, at) ** 2 + 0.4 * wide(x, at);
  };
});

/** By material, for the ones that have one. */
export const GRAINS: Partial<Record<string, Grain>> = {
  carpet: {
    createTexture: createFelt,
    relief: 0.9,
    size: [0.1, 0.1],
    tone: 0.6,
  },
  fabric: {
    createTexture: createCloth,
    relief: 0.5,
    size: [0.045, 0.045],
    tone: 0.4,
  },
  hardPlastic: {
    createTexture: createSand,
    relief: 0.22,
    size: [0.045, 0.045],
    tone: 0.1,
  },
  headliner: {
    createTexture: createFelt,
    relief: 0.35,
    size: [0.07, 0.07],
    tone: 0.14,
  },
  leather: {
    createTexture: createSkin,
    relief: 0.3,
    size: [0.036, 0.036],
    tone: 0.16,
  },
  rubber: {
    createTexture: createSand,
    relief: 0.15,
    size: [0.03, 0.03],
    tone: 0.1,
  },
  softPlastic: {
    createTexture: createPebbles,
    relief: 0.3,
    size: [0.04, 0.04],
    tone: 0.16,
  },
  wood: {
    createTexture: createVeins,
    relief: 0.12,
    size: [0.5, 0.11],
    tone: 0.6,
  },
};
GRAINS.woodLong = GRAINS.wood;

/** Grains that touch each other, with hollows between them. */
function createCells(random: () => number, count: number): Field {
  const centers = Array.from({ length: count * count }, (): Point => [
    random(),
    random(),
  ]);
  const wrap = (value: number) => (value + count) % count;

  return (x, y) => {
    const column = Math.floor(x * count);
    const row = Math.floor(y * count);
    // Of the distances, squared
    let nearest = Infinity;
    let second = Infinity;

    for (let down = row - 1; down <= row + 1; down++) {
      for (let right = column - 1; right <= column + 1; right++) {
        const [dx, dy] = centers[wrap(down) * count + wrap(right)];
        const distance =
          (right + dx - x * count) ** 2 + (down + dy - y * count) ** 2;

        if (distance < nearest) {
          second = nearest;
          nearest = distance;
        } else if (distance < second) {
          second = distance;
        }
      }
    }
    return Math.min((Math.sqrt(second) - Math.sqrt(nearest)) / 0.45, 1) ** 0.5;
  };
}

/** Smooth, between values at random. */
function createNoise(
  random: () => number,
  columns: number,
  rows = columns,
): Field {
  const values = Array.from({ length: columns * rows }, random);
  const ease = (value: number) => value * value * (3 - 2 * value);

  return (x, y) => {
    const column = Math.floor(x * columns);
    const row = Math.floor((y * rows) % rows);
    const get = (right: number, down: number) =>
      values[((row + down) % rows) * columns + ((column + right) % columns)];
    const toRight = ease(x * columns - column);
    const down = ease(((y * rows) % rows) - row);
    const top = get(0, 0) + (get(1, 0) - get(0, 0)) * toRight;
    const bottom = get(0, 1) + (get(1, 1) - get(0, 1)) * toRight;

    return top + (bottom - top) * down;
  };
}

/** Red and green are the slopes, blue is the tone: a half of each is none. It is made once. */
function createTexture(
  createField: (random: () => number) => Field,
): () => DataTexture {
  let texture: DataTexture | undefined;

  return () => {
    texture ??= drawField(createField(createRandom(11)));
    return texture;
  };
}

function drawField(field: Field): DataTexture {
  const size = TEXTURE_SIZE;
  const heights = Float32Array.from({ length: size * size }, (_, index) =>
    field((index % size) / size, Math.floor(index / size) / size),
  );
  const mean = heights.reduce((sum, height) => sum + height, 0) / (size * size);
  const pixels = new Uint8Array(4 * size * size);
  const get = (x: number, y: number) =>
    heights[((y + size) % size) * size + ((x + size) % size)];

  for (let index = 0; index < size * size; index++) {
    const x = index % size;
    const y = Math.floor(index / size);

    pixels.set(
      [
        get(x - 1, y) - get(x + 1, y) + 0.5,
        get(x, y - 1) - get(x, y + 1) + 0.5,
        heights[index] - mean + 0.5,
        1,
      ].map((value) => 255 * Math.min(Math.max(value, 0), 1)),
      4 * index,
    );
  }
  const texture = new DataTexture(pixels, size, size);
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;

  return texture;
}
