import { type Mesh } from 'three';

import { BACK } from './createBuilding';
import { createCan } from './createCan';
import { createBox, createPlate, PAINTS, WOOD } from './parts';

const GREEN = '#2d5e46';
const Z = BACK + 2.5;

export function createShelves(): Mesh[] {
  const { blue, red, yellow } = PAINTS;

  return [
    ...createShelf(14.4),
    ...createCan([45.6, 14.6, Z], 1, 2.7, blue, 'OIL'),
    ...createCan([48, 14.6, Z], 1, 2.7, blue, 'OIL'),
    ...createCan([50.4, 14.6, Z], 1, 2.7, yellow, 'OIL'),
    ...createCarton(54.4, 14.6, 4.6, 2.9),
    ...createCan([58.2, 14.6, Z], 0.8, 1.9, red, 'WAX'),
    ...createCan([60.1, 14.6, Z], 0.8, 1.9, red, 'WAX'),
    ...createCan([62.3, 14.6, Z], 0.8, 3.1, GREEN),
    ...createShelf(21),
    ...createCarton(47, 21.2, 5, 3.4),
    ...createCarton(52.6, 21.2, 4.4, 2.6),
    ...createCan([56.4, 21.2, Z], 0.9, 3.2, '#d9d4c6', 'WASH'),
    ...createCan([58.6, 21.2, Z], 0.9, 3.2, GREEN, 'WASH'),
    ...createCan([61.6, 21.2, Z], 1.2, 2.3, '#3a3d40'),
  ];
}

function createCarton(
  x: number,
  bottom: number,
  width: number,
  height: number,
): Mesh[] {
  const y = bottom + height / 2;

  return [
    createBox([x, y, Z], [width, height, 2.7], '#b08a58'),
    // The tape
    createBox([x, y, Z + 1.36], [0.5, height, 0.03], '#d8c49a'),
  ];
}

function createShelf(y: number): Mesh[] {
  return [
    createBox([54, y, Z], [21, 0.42, 3.8], WOOD),
    ...[46, 62].map((x) =>
      createPlate(
        [x, y - 2.2, BACK + 0.6],
        [
          [0, 0],
          [0.3, 0],
          [3.2, 1.9],
          [3.2, 2],
          [0, 2],
        ],
        0.16,
        PAINTS.black,
        { turn: [0, -Math.PI / 2, 0] },
      ),
    ),
  ];
}
