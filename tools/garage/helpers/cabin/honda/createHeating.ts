import { faCarSide } from '@fortawesome/free-solid-svg-icons/faCarSide';
import { faFan } from '@fortawesome/free-solid-svg-icons/faFan';
import { type BufferGeometry, Matrix4 } from 'three';

import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { drawIcon } from '../drawIcon';
import { type LabelSheet } from '../LabelSheet';
import {
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  createTube,
  getFacing,
  lift,
} from '../shapes';
import { BLACK, PIANO, SATIN } from './colors';
import { createKnurl } from './createKnurl';

const SILVER = '#a9acb0';

export function createHeating(labels: LabelSheet): Part[] {
  const place = getFacing([-47, 742.5, 459], 8);
  const face = lift(place, 3.2);
  const put = (shape: BufferGeometry, x = 0, y = 0, z = 0) =>
    shape.translate(x, y, z).applyMatrix4(place);
  const line = createTube(
    createOutline(createRectangle(239, 58.5), 13)
      .getSpacedPoints(70)
      .filter(({ y }) => y > -2)
      .toSorted((a, b) => Math.atan2(a.x, a.y + 30) - Math.atan2(b.x, b.y + 30))
      .map(({ x, y }): Point => [x, y, 2.6]),
    0.9,
    { segments: 6, up: [0, 0, 1] },
  );
  const strip = createPlate(
    createOutline(createRectangle(236, 28, [0, 14.2]), [2, 2, 12, 12]),
    6,
    0.8,
  );
  const keys = [-2, -1, 0, 1, 2].map((index) =>
    put(
      createPlate(createOutline(createRectangle(22.8, 23), 1.5), 5, 0.9),
      index * 23.5,
      -14,
      -2,
    ),
  );
  const seatKeys = [-1, 1].map((side) =>
    put(
      createPlate(
        createOutline(
          createRectangle(21, 22),
          side < 0 ? [10, 1.5, 1.5, 1.5] : [1.5, 10, 1.5, 1.5],
        ),
        5,
        0.9,
      ),
      side * 107.5,
      -14.5,
      -2,
    ),
  );
  const knobs = [-85, 85].map((x) => {
    const shift = new Matrix4().makeTranslation(x, -0.5, 0);
    return {
      face: put(
        createRing([
          [0.01, 16.4],
          [14.5, 16.4],
          [15, 17.4],
        ]).applyMatrix4(shift),
      ),
      side: put(createKnurl(18.5, 17.6, 80).applyMatrix4(shift)),
      well: put(
        createRing([
          [18, 2.4],
          [21.5, 2.6],
          [22, 1.4],
        ]).applyMatrix4(shift),
      ),
    };
  });

  labels.print(
    face,
    [0, 15.5, 150, 18],
    (context) => {
      context.font = '300 12px "Helvetica Neue", Arial';
      context.fillText('21.5', -45, 0.5);
      context.font = '500 5px "Helvetica Neue", Arial';
      context.fillText('A/C', 20, 1);
      drawSeat(context, 2, 0, 1.3, true);
      drawIcon(context, faFan, 42, -3, 5.5);

      for (let bar = 0; bar < 7; bar++) {
        context.globalAlpha = bar < 3 ? 1 : 0.35;
        context.fillRect(37 + 4 * bar, 4 - 0.5 * bar, 2.6, 1 + 0.5 * bar);
      }
    },
    1.3,
  );
  labels.print(
    face,
    [0, -13, 118, 17],
    (context) => {
      context.font = '600 3.3px Arial';
      ['FRONT', 'REAR', 'MODE'].forEach((text, index) =>
        context.fillText(text, (index - 2) * 23.5, -5.5),
      );
      drawDefroster(context, -47, 1);
      drawDefroster(context, -23.5, 1);
      drawSeat(context, 0, 1.5, 1, true);
      context.font = '600 4.6px Arial';
      context.fillText('A/C', 23.5, 1);
      drawIcon(context, faCarSide, 47, 1, 6);
    },
    1.5,
  );
  for (const side of [-1, 1]) {
    labels.print(face, [side * 108, -15, 15, 15], (context) => {
      drawSeat(context, -1, -1, 1, false);
      [0, 1, 2].forEach((dot) => context.fillRect(-3.4 + 2.6 * dot, 5, 1.4, 1));
    });
    labels.print(
      lift(place, 16.5),
      [side * 85, -0.5, 29, 29],
      (context) => {
        context.lineWidth = 0.9;
        context.beginPath();
        context.arc(0, 0, 11.5, -2.5, -0.64);
        context.stroke();
        context.font = '600 4.4px Arial';

        if (side < 0) {
          context.fillText('AUTO', 0, 0.5);
          context.strokeStyle = '#2f6df6';
          context.beginPath();
          context.arc(0, 0, 11.5, 2.35, 3.1);
          context.stroke();
          context.strokeStyle = '#e8202a';
          context.beginPath();
          context.arc(0, 0, 11.5, 0.04, 0.8);
          context.stroke();
        } else {
          context.font = '600 3.6px Arial';
          context.fillText('ON/', 3, -1.6);
          context.fillText('OFF', 3, 2.2);
          drawIcon(context, faFan, -5, 0.4, 5);
        }
      },
      1.3,
    );
  }

  return [
    createPart('silver', SILVER, put(line)),
    createPart(
      'gloss',
      PIANO,
      put(strip, 0, 0, -2.9),
      ...knobs.map(({ well }) => well),
    ),
    createPart('hardPlastic', SATIN, ...keys, ...seatKeys),
    createPart(
      'hardPlastic',
      BLACK,
      ...knobs.flatMap(({ face: front, side }) => [front, side]),
    ),
  ];
}

/** Waves of hot air under a window. */
function drawDefroster(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
): void {
  context.lineWidth = 0.7;
  context.strokeRect(x - 4.5, y - 2.8, 9, 5);

  for (const shift of [-2, 0, 2]) {
    context.beginPath();
    context.moveTo(x + shift, y + 4.4);
    context.quadraticCurveTo(x + shift + 1.6, y + 2.4, x + shift, y + 1);
    context.quadraticCurveTo(x + shift - 1.6, y - 0.6, x + shift, y - 1.8);
    context.stroke();
  }
}

/** Somebody who sits, in the air of the vents or not. */
function drawSeat(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  hasAir: boolean,
): void {
  context.save();
  context.translate(x, y);
  context.scale(size, size);
  context.lineWidth = 1.3;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(2.4, -3);
  context.lineTo(1.2, 2.4);
  context.lineTo(-2.6, 2.4);
  context.lineTo(-3.4, 4);
  context.stroke();

  if (hasAir) {
    context.beginPath();
    context.arc(2.8, -4.6, 1, 0, 7);
    context.fill();
    context.lineWidth = 0.7;
    context.beginPath();
    context.moveTo(-6, -2);
    context.lineTo(-1.5, -2);
    context.lineTo(-3, -3.4);
    context.moveTo(-1.5, -2);
    context.lineTo(-3, -0.6);
    context.stroke();
  }
  context.restore();
}
