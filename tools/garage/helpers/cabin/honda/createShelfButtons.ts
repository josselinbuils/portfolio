import { faHouse } from '@fortawesome/free-solid-svg-icons/faHouse';
import { faPowerOff } from '@fortawesome/free-solid-svg-icons/faPowerOff';
import { faSun } from '@fortawesome/free-solid-svg-icons/faSun';
import { type BufferGeometry, type Matrix4 } from 'three';

import { type Part } from '../../createParts';
import { drawIcon } from '../drawIcon';
import { type LabelSheet } from '../LabelSheet';
import {
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  getFacing,
  lift,
} from '../shapes';
import { BLACK, CHROME, PIANO, SATIN } from './colors';
import { createKnurl } from './createKnurl';

/** In the wood, under the screens. */
export function createShelfButtons(labels: LabelSheet): Part[] {
  const place = getFacing([-69, 902.2, 500], 83);
  const parkPlace = getFacing([68.5, 902.2, 500], 83);
  const put = (shape: BufferGeometry, matrix: Matrix4, x = 0, z = 0) =>
    shape.translate(x, 0, z).applyMatrix4(matrix);
  const createRim = (width: number) =>
    createPlate(
      createOutline(createRectangle(width, 26), 7, [
        createHole(createRectangle(width - 5, 21), 5),
      ]),
      5,
      1.1,
      6,
    );
  const keys = [-66, -33, 0, 33].map((x) =>
    put(
      createPlate(
        createOutline(createRectangle(32.3, 20), x === -66 ? [4, 1, 1, 4] : 1),
        3,
        0.6,
        4,
      ),
      place,
      x,
      -1,
    ),
  );
  const end = put(
    createPlate(
      createOutline(createRectangle(33, 20), [1, 4, 4, 1]),
      3,
      0.6,
      4,
    ),
    place,
    66.3,
    -1,
  );
  const park = put(
    createPlate(createOutline(createRectangle(35.5, 20), 4), 5, 1.6, 6, 3),
    parkPlace,
    0,
    -1.4,
  );
  const knob = put(createKnurl(7.3, 13.5, 44), place, 70);
  const cap = put(
    createRing(
      [
        [0.01, 13.2],
        [4.6, 13.2],
      ],
      32,
    ),
    place,
    70,
  );
  const ring = put(
    createRing(
      [
        [8, 1.8],
        [8.4, 3.2],
        [9.3, 3.2],
        [9.7, 1.8],
      ],
      48,
    ),
    place,
    70,
  );

  labels.print(
    lift(place, 2),
    [0, 0, 160, 18],
    (context) => {
      context.translate(0, 0);
      context.font = '600 4.4px Arial';
      context.fillText('HOME', -33, 4.4);
      context.fillText('AUDIO', 33, 4.4);
      context.fillText('VOL', 55, 0.4);
      drawIcon(context, faHouse, -33, -2, 6.4);
      drawIcon(context, faSun, 0, 0, 7);
      drawIcon(context, faPowerOff, 33, -2.6, 5);
      context.globalAlpha = 0.3;
      context.lineWidth = 0.8;
      context.strokeRect(-70, -4, 8, 8);
    },
    1.3,
  );
  labels.print(
    lift(parkPlace, 3.7),
    [0, 0, 20, 10],
    (context) => {
      context.lineWidth = 0.9;
      context.strokeRect(-7.5, -3, 5, 6);
      context.fillRect(-6.5, -1.8, 3, 1.6);
      context.beginPath();
      context.roundRect(-0.5, -3.4, 8, 6.8, 2);
      context.stroke();
      context.font = '700 5.5px Arial';
      context.fillText('P', 3.6, 0.3);
    },
    1.3,
  );

  return [
    createPart(
      'gloss',
      PIANO,
      put(createRim(172), place, 0, -1.2),
      put(createRim(43), parkPlace, 0, -1.2),
    ),
    createPart('hardPlastic', SATIN, ...keys, end, park),
    createPart('hardPlastic', BLACK, knob, cap),
    createPart('chrome', CHROME, ring),
  ];
}
