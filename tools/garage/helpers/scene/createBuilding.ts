import { type Mesh, PlaneGeometry } from 'three';

import { type Point3 } from '@/apps/CAD/types/Feature';

import {
  createBox,
  createCylinder,
  createDisc,
  createPart,
  createTurned,
  FACING,
} from './parts';
import { BRICKS, CLOCK, LETTERING, PLANKS, SIGN } from './textures';

export const BACK = -36;
const FRONT = 128;
const HALF_WIDTH = 66;
const HEIGHT = 41;
const LENGTH = FRONT - BACK;
const MIDDLE = (FRONT + BACK) / 2;
const WINDOW = { bottom: 13, halfWidth: 11, top: 31 };
const WINDOW_PLACES = [-20, 12, 44];

/** Walls with windows on the right, and no door at the front. */
export function createBuilding(): Mesh[] {
  return [
    ...createWalls(),
    ...WINDOW_PLACES.flatMap(createWindow),
    ...createCeiling(),
    ...[-34, 34].flatMap((x) => createLamp(x, 40)),
    createCylinder([-60, 26, BACK + 1], 2.6, 0.5, '#22262a', FACING),
    createDisc([-60, 26, BACK + 1.35], 2.4, { map: CLOCK, roughness: 0.4 }),
  ];
}

export function createLamp(x: number, z: number): Mesh[] {
  return [
    createTurned(
      [x, HEIGHT - 9, z],
      [
        [3.4, 0],
        [3.3, 0.12],
        [1.5, 1.5],
        [0.7, 1.8],
        [0.6, 2.6],
        [0, 2.7],
      ],
      { clearcoat: 1, color: '#24453a', roughness: 0.3 },
    ),
    createCylinder([x, HEIGHT - 8.6, z], 0.75, 0.9, {
      color: 'black',
      emissive: '#ffd9a0',
      emissiveIntensity: 90,
    }),
    createCylinder([x, HEIGHT - 3.4, z], 0.07, 6, '#111'),
  ];
}

export function createSigns(): Mesh[] {
  return [
    createPart(new PlaneGeometry(38, 7.2), [22, 24.5, BACK + 0.62], {
      alphaTest: 0.5,
      map: LETTERING,
      roughness: 0.9,
    }),
    createCylinder([-8.2, 33.5, BACK + 0.8], 3.4, 0.3, '#7c1014', FACING),
    createDisc([-8.2, 33.5, BACK + 1], 3.3, {
      clearcoat: 0.8,
      map: SIGN,
      roughness: 0.3,
    }),
  ];
}

function createBrickWall(at: Point3, size: Point3): Mesh {
  const [width, height, depth] = size;

  return createBox(at, size, {
    map: BRICKS,
    repeat: [Math.max(width, depth) / 22, height / 11],
    roughness: 0.9,
  });
}

function createCeiling(): Mesh[] {
  return [
    createBox([0, HEIGHT, MIDDLE], [2 * HALF_WIDTH, 0.6, LENGTH], {
      map: PLANKS,
      repeat: [5, 1],
    }),
    ...[-27, -3, 21, 45, 69, 93, 117].map((z) =>
      createBox([0, HEIGHT - 1.7, z], [2 * HALF_WIDTH, 3, 1.9], '#7a5a3c'),
    ),
    ...[-33, 33].map((x) =>
      createBox([x, HEIGHT - 3.6, MIDDLE], [1.6, 1.2, LENGTH], '#6b4d32'),
    ),
  ];
}

function createWalls(): Mesh[] {
  const { bottom, halfWidth, top } = WINDOW;
  const windowSides = WINDOW_PLACES.flatMap((z) => [
    z - halfWidth,
    z + halfWidth,
  ]);
  const pillarSides = [BACK, ...windowSides, FRONT];

  return [
    createBrickWall([0, HEIGHT / 2, BACK], [2 * HALF_WIDTH, HEIGHT, 1]),
    createBrickWall([-HALF_WIDTH, HEIGHT / 2, MIDDLE], [1, HEIGHT, LENGTH]),
    createBrickWall([HALF_WIDTH, bottom / 2, MIDDLE], [1, bottom, LENGTH]),
    createBrickWall(
      [HALF_WIDTH, (top + HEIGHT) / 2, MIDDLE],
      [1, HEIGHT - top, LENGTH],
    ),
    ...[0, 2, 4, 6].map((index) => {
      const [start, end] = pillarSides.slice(index);

      return createBrickWall(
        [HALF_WIDTH, (bottom + top) / 2, (start + end) / 2],
        [1, top - bottom, end - start],
      );
    }),
    // The paint at the bottom of the walls, its border and the skirting board
    ...(
      [
        [5.5, 11, 0.1, '#d3cab6'],
        [11.15, 0.4, 0.2, '#8d1a1c'],
        [0.5, 1, 0.3, '#4a4540'],
      ] as const
    ).flatMap(([y, height, depth, color]) => [
      createBox([0, y, BACK + 0.56], [2 * HALF_WIDTH, height, depth], {
        color,
        roughness: 0.55,
      }),
      ...[-1, 1].map((side) =>
        createBox(
          [side * (HALF_WIDTH - 0.56), y, MIDDLE],
          [depth, height, LENGTH],
          { color, roughness: 0.55 },
        ),
      ),
    ]),
  ];
}

function createWindow(z: number): Mesh[] {
  const { bottom, halfWidth, top } = WINDOW;
  const frame = { color: '#23282c', roughness: 0.5 };

  return [
    ...[-1, -1 / 3, 1 / 3, 1].map((side) =>
      createBox(
        [HALF_WIDTH, (bottom + top) / 2, z + side * halfWidth],
        [0.6, top - bottom, 0.5],
        frame,
      ),
    ),
    ...[bottom, 19, 25, top].map((y) =>
      createBox([HALF_WIDTH, y, z], [0.6, 0.5, 2 * halfWidth], frame),
    ),
    createBox(
      [HALF_WIDTH - 0.8, bottom - 0.3, z],
      [1.8, 0.5, 2 * halfWidth + 1.5],
      '#cfc6b2',
    ),
  ];
}
