import { type Mesh } from 'three';

import { type Point3 } from '@/apps/CAD/types/Feature';

import { BACK } from './createBuilding';
import {
  createBox,
  createCylinder,
  createPlate,
  createTurned,
  getSteel,
  LYING,
  PAINTS,
  WOOD,
} from './parts';

/** What stands on the floor along the wall. */
export function createStorage(): Mesh[] {
  const { red } = PAINTS;

  return [
    ...createLadder(),
    ...createToolChest(-4, '#57080c', red),
    ...createToolChest(38.4, '#122c4b', '#173a5e'),
    ...createJerrycan(12.5, '#4c5a3a'),
    ...createJerrycan(17, red),
    ...createDrum(23.6),
    ...[0.9, 2.75, 4.6, 6.45].flatMap((y) => createTyre([60.5, y, BACK + 5])),
    ...[0.9, 2.75].flatMap((y) => createTyre([53.6, y, BACK + 5.4])),
    // A fire extinguisher
    createCylinder([46.5, 5.5, BACK + 1.6], 0.85, 4.6, {
      clearcoat: 0.6,
      color: red,
      roughness: 0.3,
    }),
    createCylinder([46.5, 8.2, BACK + 1.6], 0.3, 0.9, '#1b1c1e'),
  ];
}

function createDrum(x: number): Mesh[] {
  const z = BACK + 4.2;

  return [
    createTurned(
      [x, 0, z],
      [
        [0, 0],
        [2.8, 0],
        [2.9, 0.1],
        [2.8, 0.25],
        [2.8, 2.8],
        [2.95, 2.95],
        [2.8, 3.1],
        [2.8, 5.7],
        [2.95, 5.85],
        [2.8, 6],
        [2.8, 8.5],
        [2.9, 8.65],
        [2.8, 8.75],
        [2.65, 8.7],
        [2.65, 8.55],
        [0, 8.55],
      ],
      { color: '#c79a22', roughness: 0.4 },
    ),
    createCylinder([x + 1.4, 8.7, z], 0.36, 0.25, getSteel('#9aa0a5')),
  ];
}

function createJerrycan(x: number, color: string): Mesh[] {
  const look = { color, roughness: 0.5 };
  const z = BACK + 3;

  return [
    createPlate(
      [x - 1.6, 0.1, z - 0.7],
      [
        [0.3, 0],
        [2.9, 0],
        [3.2, 0.3],
        [3.2, 3.9],
        [2.5, 4.5],
        [0.3, 4.5],
        [0, 4.2],
        [0, 0.3],
      ],
      1.4,
      look,
      { bevel: 0.16 },
    ),
    ...[-0.86, 0.86].map((angle) =>
      createBox([x, 2.2, z + 0.9], [3.6, 0.28, 0.12], look, [0, 0, angle]),
    ),
    // Its handles and its cap
    ...[-0.4, 0, 0.4].map((side) =>
      createBox([x - 0.1, 5, z + side], [1.9, 0.18, 0.18], look),
    ),
    ...[-1, 0.8].map((side) =>
      createBox([x + side, 4.8, z], [0.18, 0.5, 1], look),
    ),
    createCylinder([x + 1.25, 4.9, z], 0.36, 0.5, PAINTS.black),
  ];
}

function createLadder(): Mesh[] {
  return [
    ...[-15.6, -11].map((x) =>
      createBox([x, 14, BACK + 2.6], [0.5, 28.4, 0.9], WOOD, [-0.1, 0, 0]),
    ),
    ...Array.from({ length: 10 }, (_, rung) =>
      createCylinder(
        [-13.3, 2 + rung * 2.6, BACK + 3.8 - rung * 0.26],
        0.24,
        4.6,
        '#a9864f',
        LYING,
      ),
    ),
  ];
}

function createToolChest(
  x: number,
  color: string,
  drawerColor: string,
): Mesh[] {
  const drawers = [
    [1.9, 1.7],
    [3.7, 1.7],
    [5.4, 1.4],
    [6.8, 1.1],
    [8, 1.1],
    [9, 0.8],
  ];
  const z = BACK + 4;

  return [
    createBox([x, 5.2, z], [9.4, 8.6, 5.4], {
      clearcoat: 0.8,
      color,
      roughness: 0.35,
    }),
    ...drawers.flatMap(([y, height]) => [
      createBox([x, y, z + 2.72], [8.7, height - 0.14, 0.14], {
        clearcoat: 0.8,
        color: drawerColor,
        roughness: 0.32,
      }),
      createBox(
        [x, y + height / 2 - 0.26, z + 2.86],
        [8.3, 0.16, 0.2],
        getSteel('#d6d9dc'),
      ),
    ]),
    createBox([x, 9.68, z], [9.7, 0.36, 5.7], {
      color: '#1d1e20',
      roughness: 0.6,
    }),
    ...[-3.9, 3.9].flatMap((side) =>
      [-2, 2].map((depth) =>
        createCylinder([x + side, 0.5, z + depth], 0.5, 0.4, '#17181a', LYING),
      ),
    ),
  ];
}

/** Lies on its side. */
function createTyre([x, y, z]: Point3): Mesh[] {
  return [
    createTurned(
      [x, y, z],
      [
        [1.75, -0.85],
        [2.9, -0.9],
        [3.12, -0.72],
        [3.16, -0.3],
        [3.1, -0.28],
        [3.1, -0.2],
        [3.16, -0.18],
        [3.16, 0.18],
        [3.1, 0.2],
        [3.1, 0.28],
        [3.16, 0.3],
        [3.12, 0.72],
        [2.9, 0.9],
        [1.75, 0.85],
      ],
      { color: '#17181a', roughness: 0.85 },
    ),
    // Its rim
    createTurned(
      [x, y, z],
      [
        [1.8, -0.9],
        [1.75, 0],
        [1.8, 0.86],
        [1.6, 0.8],
        [1.45, 0.3],
        [0.5, 0.35],
        [0.45, 0.5],
        [0, 0.5],
      ],
      getSteel('#9a9ea3'),
    ),
  ];
}
