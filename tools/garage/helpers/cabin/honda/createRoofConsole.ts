import { type BufferGeometry } from 'three';

import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { type LabelSheet } from '../LabelSheet';
import {
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createSurface,
  getFacing,
  lift,
  type Spot,
} from '../shapes';
import { BLACK, OFF_WHITE, PIANO } from './colors';

/** The lamps, the emergency call, and what hides the sensors on the glass. */
export function createRoofConsole(labels: LabelSheet): Part[] {
  const place = getFacing([0, 1410.5, 264], -76);
  const put = (shape: BufferGeometry, x = 0, y = 0, z = 0) =>
    shape.translate(x, y, z).applyMatrix4(place);
  const opening: Spot[] = [
    [-87, -56],
    [87, -56],
    [98, 44],
    [-98, 44],
  ];
  const frame = put(
    createPlate(
      createOutline(
        [
          [-107, -72],
          [107, -72],
          [115, 72],
          [-115, 72],
        ],
        [4, 4, 22, 22],
        [createHole(opening, 5)],
      ),
      26,
      3.5,
      8,
      3,
    ),
    0,
    0,
    -16,
  );
  const panel = put(
    createPlate(createOutline(opening, 4), 12, 0.5),
    0,
    0,
    -7.5,
  );
  const lamps = [-1, 1].map((side) => {
    const corners: Spot[] = [
      [side * 50, -52],
      [side * 84, -52],
      [side * 88, -24],
      [side * 58, -24],
    ];
    const key: Spot[] = [
      [side * 58, -21],
      [side * 89, -21],
      [side * 91, -6],
      [side * 62, -6],
    ];
    const isLeft = side < 0;
    const order = (spots: Spot[]) => (isLeft ? spots.toReversed() : spots);

    labels.print(lift(place, 6.5), [side * 76, -13.5, 12, 9], drawLampSign);

    return {
      black: put(createPlate(createOutline(order(key), 3), 6, 1.2), 0, 0, 0.5),
      light: put(
        createPlate(createOutline(order(corners), 4), 6, 1.5),
        0,
        0,
        0.4,
      ),
      rim: put(
        createPlate(
          createOutline(
            order([
              [side * 48, -54],
              [side * 86, -54],
              [side * 90, -22.5],
              [side * 56, -22.5],
            ]),
            5,
          ),
          5,
          0.8,
        ),
        0,
        0,
        0.2,
      ),
    };
  });
  const call = put(
    createPlate(createOutline(createRectangle(24, 40), 3), 5, 1),
    -33,
    -2,
    2,
  );
  const callOff = put(
    createPlate(createOutline(createRectangle(20, 11), 2), 3, 1),
    -33,
    11,
    6,
  );
  const callKey = put(
    createPlate(createOutline(createRectangle(18, 15), 1.5), 3, 0.8),
    -33,
    -5,
    5.5,
  );
  const slider = put(
    createPlate(createOutline(createRectangle(30, 7), 2), 4, 1.5),
    0,
    -49,
    4,
  );
  const sunglasses = put(
    createPlate(createOutline(createRectangle(34, 30), 3), 1.2, 0.4),
    30,
    -4,
    4.2,
  );
  const facing = getFacing([0, 1369, 340], -30.5);
  const airbag = createPlate(createOutline(createRectangle(68, 17), 2), 5, 0.8)
    .translate(0, 0, -5)
    .applyMatrix4(facing);

  labels.print(lift(place, 4.5), [0, 33, 190, 20], drawMicrophone, 0.9);
  labels.print(lift(place, 9), [-33, 11, 16, 9], (context) => {
    context.font = '600 4.2px Arial';
    context.fillText('SOS', -3, 1.5);
    context.lineWidth = 0.9;
    context.strokeStyle = '#eef0f2';
    drawHandset(context, 4, -1.4, 2.2);
  });
  labels.print(lift(place, 8.5), [-33, -5, 17, 14], (context) => {
    context.fillStyle = '#b3131c';
    context.fillRect(-9, -8, 18, 16);
    context.fillStyle = '#f2e9e4';
    context.strokeStyle = '#f2e9e4';
    context.font = '600 4.6px Arial';
    context.fillText('SOS', -2.5, 2);
    drawHandset(context, 3.4, -2.6, 2.4);
  });
  labels.print(lift(place, 7), [-33, -19, 11, 2], (context) => {
    context.fillStyle = '#1fae46';
    context.fillRect(-4.5, -0.5, 9, 1);
  });
  labels.print(lift(place, 4.5), [0, -49, 74, 7], (context) => {
    context.font = '500 4px Arial';
    context.fillText('OFF', -25, 0);
    context.fillText('ON', 24, 0);
  });
  labels.print(lift(place, 8), [0, -49, 28, 6], (context) => {
    context.font = '500 4px Arial';
    context.fillText('DOOR', 0, 0);
  });
  labels.print(facing, [0, 0, 64, 16], (context) => {
    context.font = '600 4.3px Arial';
    context.textAlign = 'right';
    context.fillText('PASSENGER', 30, -2.4);
    context.fillText('AIRBAG', 30, 2.6);
    context.fillStyle = '#4a3732';
    context.strokeStyle = '#4a3732';
    context.textAlign = 'center';
    context.font = '500 5px Arial';
    context.fillText('ON', -27, 0);
    context.fillText('OFF', -8, 0);
    context.lineWidth = 0.7;
    context.beginPath();
    context.arc(-18, 0, 4.4, 0, 2 * Math.PI);
    context.stroke();
  });

  return [
    createPart('hardPlastic', OFF_WHITE, frame, ...createSensorCover()),
    createPart('hardPlastic', BLACK, panel, call, callOff, slider, sunglasses),
    createPart(
      'gloss',
      PIANO,
      airbag,
      callKey,
      ...lamps.flatMap(({ black, rim }) => [black, rim]),
    ),
    createPart('hardPlastic', '#e9e9e6', ...lamps.map(({ light }) => light)),
  ];
}

/** From the console, along the glass, to behind the mirror. */
function createSensorCover(): BufferGeometry[] {
  type Row = [nose: number, up: number, top: number, side: number];
  /** The front of the console, which turns up to the glass. */
  const chin: Row[] = [
    [322, 1387, 1405, 107],
    [330, 1384.6, 1405, 107],
    [334, 1381, 1405, 107],
    [347, 1359, 1405, 106],
    [350, 1355, 1405, 105.5],
    [355, 1352.4, 1405, 105],
    [366, 1351, 1403, 104],
    [373, 1352, 1400, 103],
    [377, 1356, 1400, 102],
    [377, 1390, 1400, 102],
  ];
  const cover: Row[] = [
    [368, 1354, 1408, 88],
    [390, 1349, 1402, 88],
    [420, 1342, 1391, 87],
    [450, 1335, 1378, 85],
    [480, 1329, 1365, 82],
    [505, 1326, 1353, 79],
    [518, 1327, 1347, 77],
    [525, 1332, 1342, 75],
  ];
  return [chin, cover].map((rows) =>
    createSurface(
      rows.map(([nose, up, top, side]) => {
        const half: [number, number][] = [
          [side + 1, top],
          [side, Math.min(up + 11, top)],
          [side - 3, Math.min(up + 4, top)],
          [side - 9, Math.min(up + 0.8, top)],
          [side - 18, up],
          [side / 2, up - 0.8],
          [0, up - 1],
        ];
        return [
          ...half.map(([x, height]): Point => [-x, height, nose]),
          ...half
            .slice(0, -1)
            .toReversed()
            .map(([x, height]): Point => [x, height, nose]),
        ];
      }),
    ),
  );
}

function drawHandset(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  context.lineWidth = radius / 2.2;
  context.beginPath();
  context.arc(x - radius, y + radius, 1.6 * radius, -1.5, 0);
  context.stroke();
}

function drawLampSign(context: CanvasRenderingContext2D): void {
  context.lineWidth = 0.6;
  context.beginPath();
  context.moveTo(-3.5, -1);
  context.lineTo(3.5, -1);
  context.lineTo(2, -3);
  context.lineTo(-2, -3);
  context.closePath();
  context.stroke();

  for (const x of [-2.4, -0.8, 0.8, 2.4]) {
    context.beginPath();
    context.moveTo(x, 0.2);
    context.lineTo(x * 1.3, 3.2);
    context.stroke();
  }
}

function drawMicrophone(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#050506';

  for (let row = 0; row < 5; row++) {
    for (let column = -24; column < 24; column++) {
      context.beginPath();
      context.arc(
        (column + (row % 2) / 2) * 4 + 1,
        (row - 2) * 3.7,
        1.25,
        0,
        2 * Math.PI,
      );
      context.fill();
    }
  }
}
