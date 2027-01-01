import { type Mesh } from 'three';

import { BACK } from './createBuilding';
import {
  createArc,
  createBox,
  createCylinder,
  createPlate,
  createTurned,
  getSteel,
  PAINTS,
} from './parts';
import { PEGS } from './textures';

const { PI } = Math;
const FRAME = '#a9814f';
/** Of the tools. */
const Z = BACK + 1.35;

/** The tools hang on it: their height is the one of their top. */
export function createToolboard(): Mesh[] {
  const { black, blue, red, yellow } = PAINTS;

  return [
    createBox([-37, 21.6, BACK + 0.8], [39, 12.6, 0.5], {
      map: PEGS,
      roughness: 0.75,
    }),
    ...[15.1, 28.1].map((y) =>
      createBox([-37, y, BACK + 0.9], [39.6, 0.5, 0.8], FRAME),
    ),
    ...[-56.6, -17.4].map((x) =>
      createBox([x, 21.6, BACK + 0.9], [0.5, 13, 0.8], FRAME),
    ),
    ...[6.2, 5.6, 5, 4.5, 4, 3.5, 3.1, 2.7].map((length, index) =>
      createSpanner(-54.6 + index * 1.55, 27.2, length),
    ),
    ...createHammer(-40.4, 27.2, 5.6, '#b8854f'),
    ...createHammer(-37.9, 27.2, 4.8, red),
    ...createHammer(-35.6, 27.2, 4.2, black),
    ...[yellow, yellow, red, red, blue, blue].flatMap((color, index) =>
      createScrewdriver(-32.8 + index * 1.15, 27.1, 4.6 - index * 0.35, color),
    ),
    ...createPliers(-24.4, 27.1, red),
    ...createPliers(-22.2, 27.1, blue),
    ...createPliers(-20, 27.1, black),
    ...createSaw(-52.6, 20),
    ...createLevel(-39.4, 18.6),
    ...[3.4, 3, 2.6].map((length, index) =>
      createSpanner(-33 + index * 1.5, 20.4, length),
    ),
    ...[red, blue, yellow].map((color, index) =>
      createBox([-27 + index * 2.4, 17.9, BACK + 2], [2.2, 1.5, 1.9], {
        color,
        roughness: 0.45,
      }),
    ),
  ];
}

function createHammer(
  x: number,
  y: number,
  length: number,
  color: string,
): Mesh[] {
  return [
    createPlate(
      [x - 0.16, y - length, Z],
      [
        [0, 0],
        [0.34, 0],
        [0.28, length - 0.4],
        [0.05, length - 0.4],
      ],
      0.24,
      { color, roughness: 0.5 },
    ),
    createPlate(
      [x - 0.9, y - 0.75, Z - 0.05],
      [
        [0, 0.1],
        [0.2, 0],
        [1.25, 0],
        [1.3, 0.12],
        [1.95, 0.12],
        [1.95, 0.62],
        [1.3, 0.62],
        [1.1, 0.72],
        [0.55, 0.7],
        [0, 0.35],
      ],
      0.38,
      getSteel('#565b60'),
    ),
  ];
}

function createLevel(x: number, y: number): Mesh[] {
  return [
    createBox([x, y, Z], [7.4, 0.62, 0.3], {
      color: '#e0b21c',
      roughness: 0.4,
    }),
    ...[-2.6, 0, 2.6].map((offset) =>
      createBox([x + offset, y, Z + 0.14], [0.6, 0.34, 0.1], {
        color: '#b9e07a',
        roughness: 0.1,
      }),
    ),
  ];
}

function createPliers(x: number, y: number, color: string): Mesh[] {
  return [-1, 1].flatMap((side) => [
    createPlate(
      [x, y - 3.1, Z],
      [
        [side * 0.12, 1.9],
        [side * 0.5, 1.1],
        [side * 0.62, 0.1],
        [side * 0.4, 0],
        [side * 0.26, 1],
        [side * -0.14, 1.8],
      ],
      0.2,
      { color, roughness: 0.45 },
    ),
    createPlate(
      [x, y - 1.2, Z],
      [
        [side * -0.1, -0.2],
        [side * 0.3, 0],
        [side * 0.28, 0.6],
        [side * 0.08, 1.15],
        [0, 1.15],
        [0, 0],
      ],
      0.18,
      getSteel('#8d9297'),
    ),
  ]);
}

function createSaw(x: number, y: number): Mesh[] {
  return [
    createPlate(
      [x, y - 2.6, Z],
      [
        [0, 0],
        [7, 1.4],
        [7, 2.1],
        [0, 2.4],
      ],
      0.05,
      getSteel('#c3c8cc'),
    ),
    createPlate(
      [x - 1.9, y - 2.9, Z - 0.05],
      [
        [0.2, 0],
        [1.9, 0.1],
        [2.2, 1.2],
        [2, 2.9],
        [0.9, 3],
        [0, 2.5],
      ],
      0.22,
      { color: '#9a5f32', roughness: 0.5 },
      {
        hole: [
          [0.75, 0.8],
          [1.45, 0.8],
          [1.5, 2.1],
          [0.75, 2.1],
        ],
      },
    ),
  ];
}

function createScrewdriver(
  x: number,
  y: number,
  length: number,
  color: string,
): Mesh[] {
  return [
    createTurned(
      [x, y - length * 0.42, Z + 0.15],
      [
        [0, 0],
        [0.13, 0],
        [0.24, length * 0.06],
        [0.2, length * 0.13],
        [0.27, length * 0.3],
        [0.25, length * 0.4],
        [0, length * 0.42],
      ],
      { clearcoat: 0.6, color, roughness: 0.3 },
    ),
    createCylinder(
      [x, y - length * 0.7, Z + 0.15],
      0.07,
      length * 0.58,
      getSteel('#c5cacf'),
    ),
  ];
}

/** Open at the top, round at the bottom. */
function createSpanner(x: number, y: number, length: number): Mesh {
  const halfWidth = length * 0.055;
  const radius = length * 0.11;

  return createPlate(
    [x, y - radius, Z],
    [
      ...createArc([0, 0], radius, -PI / 2 + 0.5, PI / 2 - 0.55),
      [radius * 0.3, radius * 0.1],
      [radius * -0.3, radius * 0.1],
      ...createArc([0, 0], radius, PI / 2 + 0.55, (3 * PI) / 2 - 0.5),
      [-halfWidth, radius * -1.2],
      [-halfWidth, 2 * radius - length],
      ...createArc(
        [0, radius * 1.9 - length],
        radius * 0.9,
        PI - 0.9,
        2 * PI + 0.9,
      ),
      [halfWidth, 2 * radius - length],
      [halfWidth, radius * -1.2],
    ],
    0.1,
    getSteel('#b9bec3'),
  );
}
