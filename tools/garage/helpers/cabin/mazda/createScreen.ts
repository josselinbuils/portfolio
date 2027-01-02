import { Vector3 } from 'three';

import {
  drawMap,
  MAP_SCREEN,
} from '@/apps/Garage/components/Race/helpers/drawMap';

import { type VehicleNode } from '../../createGlb';
import { createPictureNode } from '../pictures';
import {
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createSweep,
  getFacing,
} from '../shapes';
import { COLORS } from './colors';

const LEAN = 15;
const LIT = { height: 89.5, width: 154 };
const SIZE = { height: 119, width: 192 };
/** Of its face. */
const PLACE = getFacing([-40, 861, 47], LEAN);

/** The 7 inch screen that stands on the dashboard, with the track of the race. */
export function createScreen(): VehicleNode[] {
  const picture = Object.assign(document.createElement('canvas'), MAP_SCREEN);
  const corners = createRectangle(SIZE.width, SIZE.height);
  const face = createPlate(createOutline(corners, 15), 9, 2.6, 12);
  const back = createPlate(
    createOutline(createRectangle(SIZE.width - 24, SIZE.height - 22), 14),
    22,
    7,
  );
  const foot = createPlate(
    createOutline(createRectangle(120, 40, [0, -50]), 10),
    30,
    4,
  );
  const rim = createSweep(
    createOutline(createRectangle(SIZE.width - 1, SIZE.height - 1), 14.5)
      .getPoints(12)
      .slice(0, -1)
      .map(({ x, y }) => [x, y, -2.8]),
    [
      [-0.7, -0.6],
      [0.7, -0.6],
      [0.7, 0.6],
      [-0.7, 0.6],
    ],
    { isClosed: true, up: [0, 0, 1] },
  );
  drawMap(picture, { heading: Math.PI / 2, x: -4, z: 0 }, [], '15:24');

  return [
    {
      name: 'body',
      parts: [
        createPart(
          'gloss',
          COLORS.gloss,
          face.translate(0, 0, -9).applyMatrix4(PLACE),
        ),
        createPart(
          'hardPlastic',
          COLORS.black,
          back.translate(0, 0, -30).applyMatrix4(PLACE),
          foot.translate(0, 0, -38).applyMatrix4(PLACE),
        ),
        createPart('silver', COLORS.silver, rim.applyMatrix4(PLACE)),
      ],
      position: new Vector3(),
    },
    createPictureNode('navigation', picture, PLACE, { ...LIT, y: 1.5 }),
  ];
}
