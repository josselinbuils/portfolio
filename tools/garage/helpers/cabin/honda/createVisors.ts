import { type BufferGeometry, Matrix4, Vector3 } from 'three';

import { type Part } from '../../createParts';
import { type LabelSheet } from '../LabelSheet';
import {
  createCurve,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createTube,
  withTwins,
} from '../shapes';
import { HEADLINER, OFF_WHITE } from './colors';

export function createVisors(labels: LabelSheet): Part[] {
  const [inner, outer, rear]: Vector3[] = [
    new Vector3(124, 1398, 345),
    new Vector3(494, 1377, 309),
    new Vector3(124, 1436, 182),
  ];
  const right = new Vector3().subVectors(inner, outer).normalize();
  const back = new Vector3().subVectors(rear, inner);
  const down = new Vector3().crossVectors(right, back).normalize();
  const place = new Matrix4()
    .makeBasis(right, new Vector3().crossVectors(down, right), down)
    .setPosition(
      new Vector3()
        .addVectors(inner, outer)
        .multiplyScalar(0.5)
        .addScaledVector(back, 0.5)
        .addScaledVector(down, 4),
    );
  const outline = createOutline(
    [
      [-125, -82],
      [114, -82],
      [118, -68],
      [150, -68],
      [154, -82],
      [185, -82],
      [185, 82],
      [-185, 82],
      [-185, -52],
      [-133, -52],
    ],
    [14, 6, 6, 6, 6, 20, 25, 25, 20, 12],
  );
  const rod = createTube(
    createCurve(
      [
        [-118, -68, 8],
        [-150, -68, 8],
        [-166, -69, 7],
        [-172, -72, -6],
      ],
      12,
    ),
    4.5,
    { segments: 10, up: [0, 0, 1] },
  );
  const foot = createPlate(
    createOutline(createRectangle(54, 26), 13),
    10,
    4,
    6,
    3,
  ).translate(-166, -72, -5);
  const clip = [
    createPlate(
      createOutline(createRectangle(26, 24), 5),
      9,
      3,
      4,
      3,
    ).translate(134, -82, -4),
    createPlate(
      createOutline(createRectangle(20, 8), 3),
      14,
      2.5,
      4,
      3,
    ).translate(134, -72, -2),
  ];
  const strap = createPlate(
    createOutline(createRectangle(56, 162), 3),
    1.6,
    0.8,
  ).translate(46, 0, 17.2);
  const mirrored = new Matrix4()
    .makeScale(-1, 1, 1)
    .multiply(place)
    .multiply(new Matrix4().makeScale(-1, 1, 1));

  labels.print(mirrored, [70, 10, 140, 44], drawAirbagLabel, 0.85);

  const put = (...shapes: BufferGeometry[]) =>
    withTwins(...shapes.map((shape) => shape.applyMatrix4(place)));

  return [
    createPart(
      'headliner',
      HEADLINER,
      ...put(createPlate(outline, 18, 8, 6, 4), strap),
    ),
    createPart('hardPlastic', OFF_WHITE, ...put(rod, foot, ...clip)),
  ];
}

function drawAirbagLabel(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#f4f4f0';
  context.fillRect(-70, -22, 140, 44);
  context.fillStyle = '#f2c511';
  context.fillRect(-70, -22, 140, 13);
  context.fillStyle = '#111';
  context.font = '700 10px Arial';
  context.fillText('AIRBAG', 8, -15);
  context.beginPath();
  context.moveTo(-36, -20.5);
  context.lineTo(-29.5, -10.5);
  context.lineTo(-42.5, -10.5);
  context.fill();
  context.strokeStyle = '#c8202a';
  context.lineWidth = 2.6;
  context.beginPath();
  context.arc(-48, 7, 11, 0, 2 * Math.PI);
  context.moveTo(-56, -1);
  context.lineTo(-40, 15);
  context.stroke();
  context.strokeStyle = '#222';
  context.lineWidth = 1.6;

  for (const x of [-10, 48]) {
    context.beginPath();
    context.arc(x - 4, 1, 3, 0, 2 * Math.PI);
    context.moveTo(x - 6, 6);
    context.lineTo(x - 4, 14);
    context.lineTo(x + 6, 14);
    context.lineTo(x + 8, 20);
    context.stroke();
  }
  context.strokeStyle = '#999';
  context.lineWidth = 0.6;
  context.strokeRect(-28, -7, 52, 26);
  context.strokeRect(28, -7, 38, 26);
}
