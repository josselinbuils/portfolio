import { type BufferGeometry, Matrix4 } from 'three';

import { type VehicleNode } from '../../createGlb';
import { type Part } from '../../createParts';
import { type LabelSheet } from '../LabelSheet';
import { createPictureNode } from '../pictures';
import {
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createSweep,
  getFacing,
} from '../shapes';
import { BLACK, PIANO } from './colors';

/** The inside mirror, which is the screen of a camera behind a black glass. */
export function createMirror(labels: LabelSheet): {
  node: VehicleNode;
  parts: Part[];
} {
  const place = getFacing([-1.5, 1278, 486], -5.8, -8);
  const shift = (x: number, y: number, z: number) =>
    new Matrix4().makeTranslation(x, y, z);
  const keys = [-58, -38, 38, 58].map((x) =>
    createPlate(createOutline(createRectangle(18, 5), 1.5), 10, 1).applyMatrix4(
      shift(x, -34, -12),
    ),
  );
  const tab = createPlate(
    createOutline(
      [
        [-15, 0],
        [15, 0],
        [13, -12],
        [10, -24],
        [-10, -24],
        [-13, -12],
      ],
      4,
    ),
    11,
    2,
  ).applyMatrix4(shift(0, -32, -13));
  const ball = createSweep(
    [
      [0, 8, -10],
      [0, 24, -22],
      [0, 44, -24],
      [0, 62, -20],
    ],
    createRectangle(34, 20),
    { up: [1, 0, 0] },
  );
  const toCar = (shape: BufferGeometry) => shape.applyMatrix4(place);

  labels.print(place, [92, 15, 11, 7], (context) => {
    context.lineWidth = 0.7;
    context.strokeRect(-3, -2.2, 7, 4.4);
    context.strokeRect(-5, -1, 2, 2);
  });

  return {
    node: createPictureNode(
      'mirror',
      // For what the garage has behind the car
      Object.assign(document.createElement('canvas'), {
        height: 235,
        width: 1024,
      }),
      place,
      { height: 51, radius: [1, 1, 1, 1], width: 222 },
    ),
    parts: [
      createPart(
        'gloss',
        PIANO,
        toCar(
          createPlate(
            createOutline(createRectangle(250, 66), 4),
            10,
            2,
          ).translate(0, 0, -10.5),
        ),
      ),
      createPart('hardPlastic', BLACK, ...[...keys, tab, ball].map(toCar)),
    ],
  };
}
