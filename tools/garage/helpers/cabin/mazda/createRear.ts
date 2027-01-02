import { type BufferGeometry, Vector3 } from 'three';

import { type Part } from '../../createParts';
import {
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  getFacing,
  getPlacement,
  withTwins,
} from '../shapes';
import { COLORS } from './colors';

/** The hoops behind the seats. */
export function createRear(): Part[] {
  const hoops = [-1, 1].map((side) => createHoop(side));

  return [
    createPart(
      'hardPlastic',
      COLORS.hard,
      ...hoops,
      ...withTwins(createSide()),
    ),
  ];
}

/** With a round window in it. */
function createHoop(side: number): BufferGeometry {
  return createPlate(
    createOutline(
      [
        [-132, 820],
        [132, 820],
        [122, 1094],
        [-122, 1094],
      ],
      [4, 4, 60, 60],
      [createHole(createRectangle(168, 130, [0, 1000]), 46)],
    ),
    44,
    13,
    12,
    4,
  ).applyMatrix4(getFacing([side * 354, 0, -845]));
}

/** Right behind a door, up to the window. */
function createSide(): BufferGeometry {
  return createPlate(
    createOutline(createRectangle(190, 230, [0, -115]), 10),
    40,
    7,
    5,
    4,
  ).applyMatrix4(
    getPlacement(new Vector3(706, 852, -836), new Vector3(-1, 0.16, 0)),
  );
}
