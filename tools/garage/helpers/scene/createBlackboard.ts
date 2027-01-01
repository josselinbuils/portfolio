import { type Mesh } from 'three';

import { BACK } from './createBuilding';
import { createBox, createCylinder, LYING } from './parts';

const FRAME = { color: '#8a5f35', roughness: 0.5 };
const SIZE = { height: 20.4, width: 40 };
const X = 17.4;
const Y = 24.5;

/** The app writes on it. */
export function createBlackboard(): Mesh[] {
  const { height, width } = SIZE;
  const bottom = Y - height / 2;

  return [
    createBox([X, Y, BACK + 0.9], [width + 1.8, height + 1.8, 0.6], FRAME),
    createBox([X, Y, BACK + 1.25], [width, height, 0.2], {
      color: '#1f2d27',
      roughness: 0.95,
    }),
    createBox([X, bottom - 1, BACK + 1.9], [width, 0.35, 1.5], FRAME),
    createCylinder(
      [X - 12, bottom - 0.7, BACK + 2],
      0.15,
      1.6,
      '#f4f1e6',
      LYING,
    ),
    createCylinder(
      [X - 9.6, bottom - 0.7, BACK + 2.1],
      0.15,
      1.1,
      '#e8c65a',
      LYING,
    ),
    createBox([X + 11, bottom - 0.55, BACK + 2], [2.6, 0.55, 0.9], '#3a3d40'),
  ];
}
