import { type BufferGeometry, Matrix4 } from 'three';

import { type Part } from '../../createParts';
import { type LabelSheet } from '../LabelSheet';
import { type Draw } from '../pictures';
import {
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  getFacing,
  lift,
  type Spot,
} from '../shapes';
import { COLORS } from './colors';
import { createKnob } from './createKnob';
import { drawSymbol, SYMBOLS, write } from './symbols';

const AMBER = '#f08a24';
const GAP = 84;
const KNOB = { height: 21, radius: 33 };
const PANEL = getFacing([0, 629, 7], 19.4);
/** Under the heating. */
const STRIP = getFacing([0, 571, -16], 25);
const SOCKETS = getFacing([0, 533, -14], 15);
const START = getFacing([160, 659, 14], 24);
/** At the left of the steering wheel. */
const LEFT = getFacing([545, 633, 27], 32);

/** The heating, and the keys of the dashboard. */
export function createControls(labels: LabelSheet): Part[] {
  const knobs = [-1, 0, 1].map((place) =>
    PANEL.clone().multiply(new Matrix4().makeTranslation(GAP * place, 0, 0)),
  );
  const shapes = knobs.map((place, index) => {
    const { bright, face } = createKnob(KNOB.radius, KNOB.height);
    const mark = createPlate(
      createOutline(createRectangle(3, 4.6, [-30.3, 2]), 0.8),
      1,
      0.3,
    ).translate(0, 0, KNOB.height - 0.5);

    labels.print(
      lift(place, KNOB.height - 1.4),
      [0, 0, 50, 50],
      [drawTemperature, drawFan, drawDirection][index],
      1.2,
    );
    return {
      bright: bright.map((shape) => shape.applyMatrix4(place)),
      face: face.applyMatrix4(place),
      mark: mark.applyMatrix4(place),
    };
  });
  const panel = createPlate(createOutline(createRectangle(268, 82), 36), 58, 3)
    .translate(0, 0, -58)
    .applyMatrix4(PANEL);
  const strip = createStrip(labels);
  const start = createStart(labels);
  const left = createLeftKeys(labels);

  return [
    createPart(
      'hardPlastic',
      COLORS.hard,
      panel,
      ...strip.dark,
      ...createSockets(),
      ...left,
    ),
    createPart(
      'chrome',
      COLORS.chrome,
      ...shapes.flatMap(({ bright }) => bright),
      start.ring,
    ),
    createPart(
      'gloss',
      COLORS.gloss,
      ...shapes.map(({ face }) => face),
      strip.gloss,
      start.face,
    ),
    createPart('silver', COLORS.silver, strip.roof),
    createPart('rubber', '#e8641c', ...shapes.map(({ mark }) => mark)),
  ];
}

function createKey(
  [right, up]: Spot,
  [width, height]: Spot,
  out = 1.5,
): BufferGeometry {
  return createPlate(
    createOutline(createRectangle(width, height, [right, up]), 1.6),
    6,
    0.9,
  ).translate(0, 0, out - 6);
}

/** Three keys, and three blank ones below. */
function createLeftKeys(labels: LabelSheet): BufferGeometry[] {
  const signs: [draw: Draw, words: string][] = [
    [(context) => drawSymbol(context, SYMBOLS.skid, 0, -4.5, 8.5), 'OFF'],
    [(context) => drawSymbol(context, SYMBOLS.lane, 0, -4.5, 8.5), 'OFF'],
    [(context) => write(context, 'i-stop', 0, -4, 4.6), 'OFF'],
  ];
  const keys = signs.flatMap(([draw, words], index) => {
    const right = 8 + 25.4 * index;
    labels.print(lift(LEFT, 1.5), [right, 11, 22, 18], (context) => {
      draw(context);
      write(context, words, 0, 4, 4.2);
    });
    return [11, -10.4].map((up) => createKey([right, up], [24.4, 20.4]));
  });
  const frame = createPlate(
    createOutline(createRectangle(128, 50), 7, [
      createHole(createRectangle(77, 43, [33.4, 0.3]), 2),
    ]),
    9,
    1.6,
  ).translate(0, 0, -6);

  return [frame, ...keys].map((shape) => shape.applyMatrix4(LEFT));
}

/** A slot for a card, and two USB sockets. */
function createSockets(): BufferGeometry[] {
  const shapes = [
    createPlate(
      createOutline(createRectangle(98, 42), 4, [
        createHole(createRectangle(36, 15, [-20, 2]), 2),
        createHole(createRectangle(13, 6.4, [17, 8]), 1),
        createHole(createRectangle(13, 6.4, [17, -7]), 1),
        createHole(createRectangle(6, 6, [37, 0]), 2.9),
      ]),
      14,
      0.8,
    ),
    createPlate(createOutline(createRectangle(96, 40), 4), 2),
    createPlate(createOutline(createRectangle(33, 6, [-20, 4]), 1), 11),
    createPlate(createOutline(createRectangle(11, 2, [17, 9]), 0.2), 11, 0.1),
    createPlate(createOutline(createRectangle(11, 2, [17, -6]), 0.2), 11, 0.1),
  ];
  return shapes.map((shape) =>
    shape.translate(0, 0, -14).applyMatrix4(SOCKETS),
  );
}

function createStart(labels: LabelSheet) {
  labels.print(
    lift(START, 6.2),
    [0, 0, 30, 30],
    (context) => {
      context.fillStyle = '#35b35a';
      context.fillRect(-4, -11.5, 8, 2.4);
      context.fillStyle = '#e4e4e2';
      write(context, 'START', 0, -4, 4.4, { weight: 600 });
      write(context, 'STOP', 0, 1.2, 4.4, { weight: 600 });
      write(context, 'ENGINE', 0, 6.4, 4.4, { weight: 600 });
    },
    1.6,
  );
  const ring = createRing(
    [
      [21.5, -14],
      [21.5, 3],
      [20.4, 5],
      [18.8, 5.4],
      [17.4, 4],
      [17.2, -2],
    ],
    60,
  );
  const face = createRing(
    [
      [17, 0],
      [17, 5],
      [16, 6],
      [0, 6.2],
    ],
    48,
  );
  return { face: face.applyMatrix4(START), ring: ring.applyMatrix4(START) };
}

/** The roof, the light of the airbag, and the heating of the seats. */
function createStrip(labels: LabelSheet) {
  const print = (right: number, width: number, draw: Draw) =>
    labels.print(lift(STRIP, 1.6), [right, 0, width, 24], draw);

  print(-13, 70, (context) => {
    write(context, 'PASSENGER', -18, -3.4, 5);
    write(context, 'AIRBAG', -18, 3, 5);
    drawSymbol(context, SYMBOLS.skid, 12, 0, 11, { color: AMBER });
    write(context, 'OFF', 25, 0, 5, { color: AMBER });
  });
  for (const right of [39.5, 67.5]) {
    print(right, 24, (context) => {
      drawSymbol(context, SYMBOLS.seat, 4, 0, 13);

      for (const bar of [-1, 0, 1]) {
        context.fillStyle = AMBER;
        context.fillRect(-10, 4.6 * bar - 1.4, 7, 2.8);
      }
    });
  }
  print(-68, 32, (context) => {
    drawSymbol(context, SYMBOLS.roof, -11, -8, 6);
    drawSymbol(context, SYMBOLS.car, 11, -8, 6);
  });

  return {
    dark: [
      createPlate(
        createOutline(createRectangle(172, 31), 7, [
          createHole(createRectangle(166, 25), 4),
        ]),
        20,
        1,
      ).translate(0, 0, -18),
      createPlate(createOutline(createRectangle(168, 27), 4), 3).translate(
        0,
        0,
        -9,
      ),
      createKey([39.5, 0], [26, 24.4]),
      createKey([67.5, 0], [27, 24.4]),
      createKey([-68, 0], [29, 24.4], 0.6),
    ].map((shape) => shape.applyMatrix4(STRIP)),
    gloss: createKey([-13, 0], [77, 24.4]).applyMatrix4(STRIP),
    roof: createKey([-68, -3], [24, 9], 5).applyMatrix4(STRIP),
  };
}

function drawDirection(context: CanvasRenderingContext2D): void {
  write(context, 'AUTO', -13.5, 0, 4.4);

  for (let index = 0; index < 5; index++) {
    const angle = -1.75 + 0.55 * index;
    drawSymbol(
      context,
      [
        SYMBOLS.face,
        SYMBOLS.faceFeet,
        SYMBOLS.feet,
        SYMBOLS.feetGlass,
        SYMBOLS.defrost,
      ][index],
      17.5 * Math.cos(angle),
      17.5 * Math.sin(angle),
      7.2,
    );
  }
  drawSymbol(context, SYMBOLS.defrostRear, 2.5, 1, 9);
  context.fillStyle = '#4a4038';
  context.fillRect(-1, 9.5, 7, 2);
}

function drawFan(context: CanvasRenderingContext2D): void {
  write(context, 'AUTO', -14, 0, 4.4);
  write(context, '0', -12, 11.5, 5);

  for (let index = 0; index < 9; index++) {
    context.save();
    context.rotate(-1.05 + 0.285 * index);
    context.fillRect(
      -1 - 0.1 * index,
      -19.5,
      2 + 0.2 * index,
      2.4 + 0.3 * index,
    );
    context.restore();
  }
  drawSymbol(context, SYMBOLS.fan, 15, 10.5, 8);
  drawSymbol(context, SYMBOLS.car, 1.5, 3, 10);
  context.fillStyle = AMBER;
  context.fillRect(-2, 11, 7, 2);
}

function drawTemperature(context: CanvasRenderingContext2D): void {
  const gradient = context.createLinearGradient(-15, 0, 15, 0);
  gradient.addColorStop(0, '#3d7fd6');
  gradient.addColorStop(0.42, '#3d7fd6');
  gradient.addColorStop(0.58, '#d2303a');
  gradient.addColorStop(1, '#d2303a');

  context.lineCap = 'butt';
  context.lineWidth = 3;
  context.strokeStyle = gradient;
  context.beginPath();
  context.arc(0, 0, 17, 0.84 * Math.PI, 2.16 * Math.PI);
  context.stroke();
  context.strokeStyle = '#050505';
  context.lineWidth = 0.7;

  for (let index = 1; index < 14; index++) {
    const angle = (0.84 + (1.32 * index) / 14) * Math.PI;
    context.beginPath();
    context.moveTo(15 * Math.cos(angle), 15 * Math.sin(angle));
    context.lineTo(19 * Math.cos(angle), 19 * Math.sin(angle));
    context.stroke();
  }
  write(context, '15', -12, 13.5, 5);
  write(context, '22', 0, -10, 5);
  write(context, '29', 12, 13.5, 5);
  write(context, 'A/C', 0, 2, 6);
  context.fillStyle = '#4a4038';
  context.fillRect(-3.5, 9.5, 7, 2);
}
