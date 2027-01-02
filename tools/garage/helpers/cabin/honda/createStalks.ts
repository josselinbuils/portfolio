import { type BufferGeometry, Matrix4, PlaneGeometry, Vector3 } from 'three';

import { type Part } from '../../createParts';
import { type LabelSheet } from '../LabelSheet';
import { type Draw } from '../pictures';
import { createPart, createRing, getFacing } from '../shapes';
import { BLACK } from './colors';

const LENGTH = 150;
const RADIUS = 13.5;

/** Behind the steering wheel: the lights on the left of the driver, the wipers on the right. */
export function createStalks(labels: LabelSheet): Part[] {
  const shapes = [-1, 1].map((side) => {
    const along = new Vector3(145 * side, 17, -10).normalize();
    const out = new Vector3(0, 0, 1)
      .addScaledVector(along, -along.z)
      .normalize();
    const place = getFacing([365, 940, 315], 24).multiply(
      new Matrix4().makeTranslation(55 * side, 12, -100),
    );
    const axis = new Matrix4().makeBasis(
      out,
      new Vector3().crossVectors(along, out),
      along,
    );
    /** The signs are read from left to right. */
    const face = place
      .clone()
      .multiply(
        new Matrix4().makeTranslation(...along.multiplyScalar(104).toArray()),
      )
      .multiply(
        new Matrix4().makeBasis(
          along.normalize().clone().multiplyScalar(side),
          new Vector3().crossVectors(out, along).multiplyScalar(side),
          out,
        ),
      );
    printAround(labels, face, side < 0 ? drawLights : drawWipers);

    return createRing(
      [
        [8, 0],
        [8, 42],
        [12.6, 48],
        [RADIUS, 50],
        [RADIUS, 82],
        [12.6, 82.4],
        [12.6, 83.4],
        [RADIUS, 83.8],
        [RADIUS, 114],
        [12.6, 114.4],
        [12.6, 115.4],
        [RADIUS, 115.8],
        [RADIUS, LENGTH - 3],
        [12.4, LENGTH - 0.8],
        [10.5, LENGTH],
        [0.01, LENGTH],
      ],
      28,
    )
      .applyMatrix4(axis)
      .applyMatrix4(place);
  });
  return [createPart('hardPlastic', BLACK, ...shapes)];
}

/** Half a disc with its rays. */
function drawLamp(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
): void {
  context.lineWidth = 0.7;
  context.beginPath();
  context.arc(x + 0.6, y, 2, -Math.PI / 2, Math.PI / 2);
  context.closePath();
  context.stroke();

  for (const shift of [-1.6, 0, 1.6]) {
    context.beginPath();
    context.moveTo(x - 0.6, y + shift);
    context.lineTo(x - 3.4, y + shift + 0.5);
    context.stroke();
  }
}

function drawLights(context: CanvasRenderingContext2D): void {
  context.font = '600 5px Arial';
  context.textAlign = 'right';
  context.fillText('OFF', -24, -9);
  context.fillText('AUTO', -24, -2.6);
  context.fillText('OFF', 8, -9);
  context.textAlign = 'center';

  for (const [x, y] of [
    [-22, -9],
    [-22, -2.6],
    [-22, 3.6],
    [-22, 9.8],
    [10, -9],
    [10, -2.6],
    [10, 3.6],
  ]) {
    context.fillRect(x, y - 0.4, 2.6, 0.8);
  }
  for (const [x, y] of [
    [-29, 3.6],
    [-29, 9.8],
    [-12, -2.6],
    [4, -2.6],
    [4, 3.6],
  ]) {
    drawLamp(context, x, y);
  }
  // Turn arrows
  context.lineWidth = 0.7;

  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(27 + 1.5 * side, -1.4);
    context.lineTo(27 + 4 * side, -1.4);
    context.lineTo(27 + 4 * side, -3);
    context.lineTo(27 + 7.5 * side, 0);
    context.lineTo(27 + 4 * side, 3);
    context.lineTo(27 + 4 * side, 1.4);
    context.lineTo(27 + 1.5 * side, 1.4);
    context.closePath();
    context.stroke();
  }
}

function drawWipers(context: CanvasRenderingContext2D): void {
  context.font = '600 5px Arial';
  ['MIST', 'OFF', 'INT', 'ON'].forEach((text, index) => {
    context.fillText(text, 2, 6.2 * (index - 1.5));
    context.fillRect(9, 6.2 * (index - 1.5) - 0.4, 2.6, 0.8);
  });
  context.fillText('REAR', 29, 3.4);
  context.lineWidth = 0.8;
  context.strokeRect(24.5, -5.5, 9, 5.4);
  context.beginPath();
  context.arc(-12, 3, 6, -2.5, -0.64);
  context.moveTo(-12, 3);
  context.lineTo(-9, -3);
  context.stroke();
}

/** On the half of a stalk that the driver sees. */
function printAround(labels: LabelSheet, place: Matrix4, draw: Draw): void {
  const size: [number, number] = [80, 32];
  const shape: BufferGeometry = new PlaneGeometry(...size, 1, 10);
  const { position } = shape.attributes;
  const radius = RADIUS + 0.15;

  for (let index = 0; index < position.count; index++) {
    const angle = position.getY(index) / radius;
    position.setY(index, radius * Math.sin(angle));
    position.setZ(index, radius * Math.cos(angle));
  }
  labels.wrap(shape.applyMatrix4(place), size, draw);
}
