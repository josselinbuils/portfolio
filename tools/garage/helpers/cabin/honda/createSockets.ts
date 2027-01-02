import { type BufferGeometry } from 'three';

import { type Part } from '../../createParts';
import { type LabelSheet } from '../LabelSheet';
import {
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  getFacing,
  lift,
  type Spot,
} from '../shapes';
import { BLACK, CHROME, PLASTIC } from './colors';

/** Under the heating. */
export function createSockets(labels: LabelSheet): Part[] {
  const place = getFacing([-25, 651, 518], -21.6);
  const put = (shape: BufferGeometry, x = 0, y = 0, z = 0) =>
    shape.translate(x, y, z).applyMatrix4(place);
  const lid = ([width, height]: Spot, [x, y]: Spot, radius = 3) =>
    put(
      createPlate(createOutline(createRectangle(width, height), radius), 5, 1),
      x,
      y,
      0,
    );
  const ports = [-36, 0, 36].map((x) => ({
    inside: put(
      createPlate(createOutline(createRectangle(12, 2.6), 0.4), 2, 0.3),
      x,
      -30,
      3,
    ),
    rim: put(
      createPlate(
        createOutline(createRectangle(19, 11), 2.5, [
          createHole(createRectangle(16, 7.6), 1.4),
        ]),
        3,
        0.6,
      ),
      x,
      -30,
      2,
    ),
  }));

  labels.print(lift(place, 5), [0, 20, 128, 34], (context) => {
    context.font = '600 3.6px Arial';
    context.fillText('AC', -52, -2);
    context.fillText('230V', -52, 2.5);
    context.fillText('AC230V', -7, 8);
    context.fillText('1500W', -7, 12);
    context.fillText('POWER', 45, 8);
    context.fillText('OUTLET', 45, 12);
    context.lineWidth = 0.7;
    context.beginPath();
    context.arc(-7, -5, 6, 0, 7);
    context.stroke();
  });

  return [
    createPart(
      'hardPlastic',
      PLASTIC,
      put(
        createPlate(
          createOutline(createRectangle(154, 114), 15, [
            createHole(createRectangle(134, 94), 8),
          ]),
          16,
          3,
          8,
          3,
        ),
        0,
        0,
        -7,
      ),
    ),
    createPart(
      'hardPlastic',
      BLACK,
      put(
        createPlate(createOutline(createRectangle(138, 98), 8), 2, 0.3),
        0,
        0,
        0.5,
      ),
      lid([26, 36], [-52, 20]),
      lid([56, 44], [-7, 20], 5),
      lid([40, 44], [45, 20], 5),
    ),
    createPart('chrome', CHROME, ...ports.map(({ rim }) => rim)),
    createPart('hardPlastic', '#3a3b3d', ...ports.map(({ inside }) => inside)),
  ];
}
