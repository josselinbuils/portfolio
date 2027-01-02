import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three';

import { type VehicleNode } from '../../createGlb';
import { type Point } from '../../rider/fields';
import { LabelSheet } from '../LabelSheet';
import { type Draw } from '../pictures';
import {
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  createStitches,
  createSurface,
  getFacing,
  lift,
  mergeParts,
  type Spot,
} from '../shapes';
import { BLACK, CHROME, PIANO } from './colors';
import { createWheelPod } from './createWheelPod';

const CENTER: Point = [365, 940, 315];
const LEATHER = '#2b2b2d';
/** Of the dome, under the middle of the ring. */
const HUB = -15;
const RADIUS = 185;
const SATIN = '#3b3d41';
/** In degrees, from the right of the driver: where the ring is shiny. */
const SHINY_ARCS = [
  [17, 163],
  [200, 340],
];

/** In the axes of the driver, from the middle of the ring. */
export function createSteeringWheel(): VehicleNode {
  const labels = new LabelSheet(512);
  const place = getFacing(CENTER, 24);
  const put = (...shapes: BufferGeometry[]) =>
    shapes.map((shape) => shape.applyMatrix4(place));
  const ring = createSurface(
    Array.from({ length: 144 }, (_, index) =>
      Array.from({ length: 24 }, (_unused, side) =>
        getRingPoint((360 * index) / 144, (360 * side) / 24),
      ),
    ),
    { isRound: true, isTube: true },
  );
  const arcs = SHINY_ARCS.map(([from, to]) =>
    createSurface(
      Array.from({ length: 61 }, (_, index) =>
        [4, 6, 9, 20, 32, 44, 56, 66, 69, 71].map((side, edge, { length }) =>
          getRingPoint(
            MathUtils.lerp(from, to, index / 60),
            side,
            edge % (length - 1) ? 0.9 : -0.6,
          ),
        ),
      ),
    ),
  );
  const joints = SHINY_ARCS.flat().map((angle) =>
    createSurface(
      [-0.3, -0.22, 0.22, 0.3].map((shift, row) =>
        Array.from({ length: 25 }, (_, side) =>
          getRingPoint(angle + shift, 15 * side, row % 3 ? 0.35 : -0.4),
        ),
      ),
    ),
  );
  const seam = Array.from({ length: 181 }, (_, index) =>
    getRingPoint(2 * index, 152, 0.1),
  );
  const stitches = [-0.75, 0.75].map((slant) =>
    createStitches(
      seam,
      (point) => new Vector3(-point.x, -point.y, 0).normalize().setZ(0.55),
      { gap: 0.4, length: 4.6, slant, width: 0.75 },
    ),
  );
  const [leftPod, rightPod] = [true, false].map((isLeft) =>
    createWheelPod(isLeft, place, labels),
  );

  const heatingKey = createHeatingKey(place, labels);

  drawHub(labels, place);

  return {
    name: 'steering wheel',
    parts: mergeParts([
      labels.getPart(),
      createPart('leather', LEATHER, ...put(ring, createDome())),
      createPart(
        'gloss',
        PIANO,
        ...put(
          ...arcs,
          leftPod.plate,
          rightPod.plate,
          ...leftPod.keys,
          ...rightPod.keys,
        ),
      ),
      createPart('hardPlastic', BLACK, ...put(...joints, createGroove())),
      createPart('stitch', '#3a3a3d', ...put(...stitches)),
      createPart(
        'hardPlastic',
        SATIN,
        ...put(...leftPod.middle, ...rightPod.middle),
      ),
      createPart('hardPlastic', '#6c6e72', heatingKey),
      createPart('chrome', CHROME, ...put(...createEmblem(), leftPod.rim)),
    ]),
    position: new Vector3(...CENTER).multiplyScalar(0.001),
  };
}

/** Of the airbag, with a thin groove around its middle. */
function createDome(): BufferGeometry {
  return createRing(
    [
      [0.01, 1.3],
      [12, 1.2],
      [24, 0.7],
      [36, -0.4],
      [45, -1.7],
      [49, -2.5],
      [49.5, -3.5],
      [50.5, -3.5],
      [51, -2.9],
      [56, -4.6],
      [60, -7],
      [63, -10.4],
      [64.5, -14.5],
      [65, -24],
    ],
    96,
  ).translate(0, HUB, 0);
}

/** The mark of the make, in relief. */
function createEmblem(): BufferGeometry[] {
  const frame: Spot[] = [
    [-20.5, -20.5],
    [20.5, -20.5],
    [25, 20.5],
    [-25, 20.5],
  ];
  const inside: Spot[] = [
    [-17.6, -17.8],
    [17.6, -17.8],
    [21.6, 17.8],
    [-21.6, 17.8],
  ];
  const upright: Spot[] = [
    [8.5, -18.6],
    [14.5, -18.6],
    [14.2, -6],
    [19.4, 18.6],
    [12, 18.6],
    [7.6, -3],
  ];
  const plates = [
    createOutline(frame, 7, [createHole(inside, 5)]),
    createOutline(upright, [0.4, 0.4, 6, 0.4, 0.4, 6]),
    createOutline(
      upright.map(([x, y]): Spot => [-x, y]).toReversed(),
      [6, 0.4, 0.4, 6, 0.4, 0.4],
    ),
    createOutline(createRectangle(18, 6.4, [0, -2.6]), 0.3),
  ];
  return plates.map((outline) =>
    createPlate(outline, 4.4, 1.3, 6, 3).translate(0, HUB, -0.8),
  );
}

/** Between the dome and what holds it. */
function createGroove(): BufferGeometry {
  return createRing(
    [
      [64, -18],
      [70, -18],
    ],
    64,
  ).translate(0, HUB, 0);
}

function createHeatingKey(place: Matrix4, labels: LabelSheet): BufferGeometry {
  const keyPlace = place
    .clone()
    .multiply(new Matrix4().makeTranslation(99, -47.5, -17))
    .multiply(new Matrix4().makeRotationX(0.35));

  labels.print(lift(keyPlace, 4), [3, 0, 30, 12], (context) => {
    context.fillRect(-11, -2.4, 1, 4.8);
    context.lineWidth = 0.9;
    context.beginPath();
    context.arc(2, 0, 4.4, 0, 7);
    context.moveTo(-2.4, 0);
    context.lineTo(6.4, 0);
    context.stroke();

    for (const x of [9, 11.4]) {
      context.beginPath();
      context.moveTo(x, 3);
      context.quadraticCurveTo(x + 1.6, 1, x, -0.5);
      context.quadraticCurveTo(x - 1.4, -2, x, -3.6);
      context.stroke();
    }
  });

  return createPlate(
    createOutline(
      [
        [-28, -6],
        [-24, -10],
        [12, -7.5],
        [22, 8],
        [-20, 8],
      ],
      [3, 3, 5, 3, 3],
    ),
    9,
    1.6,
    5,
    3,
  )
    .translate(0, 0, -5)
    .applyMatrix4(keyPlace);
}

/** What is pressed in the dome. */
function drawHub(labels: LabelSheet, place: Matrix4): void {
  const dome = place
    .clone()
    .multiply(new Matrix4().makeTranslation(0, HUB, -1.2));
  const press =
    (draw: Draw): Draw =>
    (context) => {
      context.save();
      context.globalAlpha = 0.16;
      context.translate(0.25, 0.3);
      draw(context);
      context.restore();
      context.fillStyle = '#0d0d0e';
      context.strokeStyle = '#0d0d0e';
      context.globalAlpha = 0.75;
      draw(context);
    };

  labels.print(
    dome,
    [0, -35.5, 34, 14],
    press((context) => {
      context.font = '700 7px Arial';
      context.fillText('SRS', 0, -2.6);
      context.font = '700 4.8px Arial';
      context.fillText('AIRBAG', 0, 3.6);
    }),
  );
  for (const side of [-1, 1]) {
    labels.print(
      dome,
      [side * 39, 0, 9, 9],
      press((context) => {
        context.scale(side, 1);
        context.lineWidth = 0.7;
        context.beginPath();
        context.moveTo(3, -2.6);
        context.lineTo(-3, -0.8);
        context.lineTo(-3, 0.8);
        context.lineTo(3, 2.6);
        context.closePath();
        context.stroke();
      }),
    );
  }
}

/** On the ring: around it, then around its section, from the outside to the driver, in degrees. */
function getRingPoint(around: number, side: number, out = 0): Point {
  const [angle, turn] = [around, side].map(MathUtils.degToRad);
  const toSpoke = Math.abs(
    ((around + 90) % 180) - 90 + (around < 90 || around > 270 ? 4 : -4),
  );
  const grip = 9 * (1 - MathUtils.smoothstep(toSpoke, 14, 46));
  const half = 15.5 + grip / 2;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const radius =
    RADIUS - half + (half + out) * Math.sign(cos) * Math.abs(cos) ** 0.9;

  return [
    radius * Math.cos(angle),
    radius * Math.sin(angle),
    (16.8 + out) * Math.sign(sin) * Math.abs(sin) ** 0.9,
  ];
}
