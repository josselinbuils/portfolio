import { type Mesh } from 'three';

import { type Point3 } from '@/apps/CAD/types/Feature';

import { BACK } from './createBuilding';
import { createCan } from './createCan';
import {
  createBox,
  createCylinder,
  FACING,
  getSteel,
  PAINTS,
  WOOD,
} from './parts';

const TOP = 9.5;

/** With everything that is on it and below. */
export function createBench(): Mesh[] {
  const { black, blue, red } = PAINTS;

  return [
    createBox([-37, 9.1, BACK + 4.1], [37, 0.8, 7.2], WOOD),
    ...[-55, -19].flatMap((x) =>
      [1, 7.2].map((z) =>
        createBox([x, 4.4, BACK + z], [0.8, 8.7, 0.8], {
          color: '#2c3034',
          roughness: 0.5,
        }),
      ),
    ),
    createBox([-37, 8.3, BACK + 7.2], [36, 0.8, 0.3], '#2c3034'),
    createBox([-37, 2.1, BACK + 4.1], [36, 0.35, 6.4], WOOD),
    ...createDrawers(),
    ...createCrate([-48, 2.3, BACK + 4.4]),
    ...createCrate([-40.5, 2.3, BACK + 4.4]),
    ...createVice([-52, TOP, BACK + 5.4]),
    ...createRadio([-43.5, TOP, BACK + 3.2]),
    ...createCan([-37.5, TOP, BACK + 3.4], 0.85, 2, blue, 'PAINT'),
    ...createCan([-35.4, TOP, BACK + 3.8], 0.7, 1.6, '#d9d4c6'),
    ...createCan([-32.9, TOP, BACK + 3.2], 0.95, 2.6, red, 'OIL'),
    // A toolbox
    createBox([-24.5, 10.4, BACK + 4], [5, 1.8, 2.4], {
      clearcoat: 0.5,
      color: red,
      roughness: 0.4,
    }),
    createBox([-24.5, 11.5, BACK + 4], [2, 0.25, 0.3], black),
  ];
}

function createCrate([x, y, z]: Point3): Mesh[] {
  return [0.5, 1.6, 2.7].flatMap((height) => [
    createBox([x, y + height, z + 2], [5.4, 0.85, 0.2], WOOD),
    ...[-2.7, 2.7].map((side) =>
      createBox([x + side, y + height, z], [0.2, 0.85, 4], WOOD),
    ),
  ]);
}

function createDrawers(): Mesh[] {
  return [
    createBox([-27, 6.1, BACK + 4.4], [9, 4, 5.6], {
      color: '#33413f',
      roughness: 0.4,
    }),
    ...[5.1, 7.1].flatMap((y) => [
      createBox([-27, y, BACK + 7.24], [8.6, 1.8, 0.1], {
        color: '#3c4d4a',
        roughness: 0.4,
      }),
      createBox(
        [-27, y + 0.2, BACK + 7.4],
        [2.4, 0.18, 0.2],
        getSteel('#d6d9dc'),
      ),
    ]),
  ];
}

function createRadio([x, y, z]: Point3): Mesh[] {
  const wood = '#7a4a2a';

  return [
    createBox([x, y + 1.15, z], [4.2, 2.3, 1.3], {
      clearcoat: 0.5,
      color: wood,
      roughness: 0.4,
    }),
    createBox([x - 0.7, y + 1.15, z + 0.68], [2.3, 1.8, 0.06], '#d9c69a'),
    ...[0.35, 0.75, 1.15, 1.55, 1.95].map((height) =>
      createBox([x - 0.7, y + height, z + 0.72], [2.2, 0.08, 0.06], wood),
    ),
    createCylinder([x + 1.3, y + 1.5, z + 0.75], 0.5, 0.2, '#f1e3bd', FACING),
    createCylinder(
      [x + 1.3, y + 0.6, z + 0.78],
      0.24,
      0.26,
      PAINTS.black,
      FACING,
    ),
    // Its antenna
    createCylinder(
      [x + 1.7, y + 3.2, z - 0.3],
      0.04,
      2.4,
      getSteel('#c9cdd1'),
      [0, 0, -0.35],
    ),
  ];
}

function createVice([x, y, z]: Point3): Mesh[] {
  const blue = { color: '#2d4f73', roughness: 0.45 };
  const steel = getSteel('#b9bec3');

  return [
    createCylinder([x, y + 0.25, z], 1.1, 0.5, blue),
    createBox([x, y + 1.1, z], [1.3, 1.3, 2.2], blue),
    ...[0.7, 1.7].map((jaw) =>
      createBox([x, y + 1.7, z + jaw], [2.1, 1, 0.5], blue),
    ),
    createCylinder([x, y + 1.2, z + 2.2], 0.2, 1.4, steel, FACING),
    createCylinder([x, y + 1.2, z + 2.8], 0.09, 2.2, steel, [0, 0, 0.5]),
  ];
}
