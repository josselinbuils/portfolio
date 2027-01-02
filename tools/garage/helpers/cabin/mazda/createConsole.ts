import { Box3, type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three';

import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { type LabelSheet } from '../LabelSheet';
import {
  createCircle,
  createCurve,
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  createSolid,
  createStitches,
  createSurface,
  createTube,
  getFacing,
  getPlacement,
  lift,
  type Spot,
  withTwins,
} from '../shapes';
import { COLORS } from './colors';
import { createKnob } from './createKnob';
import { drawSymbol, SYMBOLS, write } from './symbols';

/** The console goes up a bit towards the rear. */
const LEVEL = 94.2;
const COMMAND = getFacing([12, 480, -334], LEVEL);
const LEVER = getFacing([0, 466, -182], LEVEL);
const BALL: Point = [0, 597, -178];

/** The levers and the keys between the seats. */
export function createConsole(labels: LabelSheet): Part[] {
  const command = createCommand(labels);
  const gear = createGearLever(labels);
  const brake = createHandbrake();

  return [
    createPart(
      'gloss',
      COLORS.gloss,
      ...command.gloss,
      gear.badge,
      ...createCups(),
    ),
    createPart('chrome', COLORS.chrome, ...command.bright, ...gear.bright),
    createPart('metal', '#303134', gear.plate),
    createPart('silver', COLORS.silver, gear.neck),
    createPart('leather', COLORS.leather, ...gear.leather, ...brake.leather),
    createPart(
      'hardPlastic',
      COLORS.hard,
      ...command.dark,
      ...brake.dark,
      ...withTwins(createWall()),
    ),
    createPart('stitch', COLORS.thread, ...gear.seams, ...brake.seams),
  ];
}

/** Along a side of the ball. */
function createBallSeam(side: number): BufferGeometry {
  const line = Array.from({ length: 15 }, (_, index): Point => {
    const angle = MathUtils.lerp(-0.7, 0.95, index / 14);
    const turn = 0.5 * side + Math.PI / 2;
    const radius = 24.6 * Math.cos(angle);
    return [
      radius * Math.cos(turn),
      -radius * Math.sin(turn),
      24.6 * Math.sin(angle),
    ];
  });
  return createStitches(line, (point) => point.clone().normalize(), {
    gap: 1.2,
    length: 2.6,
    slant: 1,
    width: 0.8,
  }).applyMatrix4(getFacing(BALL, 82));
}

function createBootSeam(degrees: number, shift: number): BufferGeometry {
  const line = Array.from({ length: 20 }, (_, index): Point => {
    const height = 0.08 + (0.86 * index) / 19;
    const radius = MathUtils.lerp(70, 14, height);
    const angle = MathUtils.degToRad(degrees) + shift / radius;
    const [right, up, out] = getBootPoint(angle, height);
    return [right * 1.006, up * 1.006, out + 0.4];
  });
  return createStitches(line, ({ x, y }) =>
    new Vector3(x, y, 45).normalize(),
  ).applyMatrix4(LEVER);
}

function createCommand(labels: LabelSheet) {
  const knob = createKnob(24, 21);
  const volume = createKnob(11.5, 13);
  const atVolume = new Matrix4().makeTranslation(1, -46, 3);
  const above = lift(COMMAND, 3.2);

  labels.print(
    above,
    [0, -6, 90, 122],
    (context) => {
      const draw = (path: string, right: number, up: number, size = 7.5) =>
        drawSymbol(context, path, right, -up, size);
      context.translate(0, -6);
      draw(SYMBOLS.note, -34, 20);
      draw(SYMBOLS.home, -20, 40);
      write(context, 'NAV', 8, -45, 5.2);
      draw(SYMBOLS.back, -33, -42);
      draw(SYMBOLS.star, 31, -30);
      draw(SYMBOLS.mute, 22, -40, 5);
      write(context, 'PUSH', -15, 33, 3.6);
      write(context, 'VOL', 19, 56, 3.6);
    },
    0.75,
  );
  // The joints between the keys
  const joints = [
    [-16, 36, 12],
    [26, 34, -38],
    [-37, 2, 90],
    [-29, -30, 40],
    [33, -18, -60],
  ].map(([right, up, turn]) =>
    createPlate(createOutline(createRectangle(0.8, 24)), 0.5, 0.1)
      .rotateZ(MathUtils.degToRad(turn))
      .translate(right, up, 2.75),
  );

  return {
    bright: [
      ...knob.bright.map((shape) => shape.translate(0, 6, 3)),
      ...volume.bright.map((shape) => shape.applyMatrix4(atVolume)),
    ].map((shape) => shape.applyMatrix4(COMMAND)),
    dark: joints.map((shape) => shape.applyMatrix4(COMMAND)),
    gloss: [
      createPlate(
        createOutline(createRectangle(92, 126, [0, -5]), [14, 14, 26, 26]),
        12,
        1.4,
      ).translate(0, 0, -9),
      knob.face.translate(0, 6, 3),
      volume.face.applyMatrix4(atVolume),
    ].map((shape) => shape.applyMatrix4(COMMAND)),
  };
}

/** Black, with a thin edge. */
function createCups(): BufferGeometry[] {
  return [-567.5, -651.5].map((forward) =>
    createRing(
      [
        [33, -14],
        [33, 1],
        [34, 2.6],
        [36, 3.2],
        [38.5, 2.6],
        [39.5, 0],
      ],
      60,
    ).applyMatrix4(getFacing([0, 493.5, forward], 90)),
  );
}

function createGearBoot(): BufferGeometry {
  return createSurface(
    Array.from({ length: 84 }, (_, index) => {
      const angle = (index / 84) * 2 * Math.PI;
      return Array.from({ length: 21 }, (_row, row) =>
        getBootPoint(angle, row / 20),
      );
    }),
    { isRound: true },
  ).applyMatrix4(LEVER);
}

function createGearLever(labels: LabelSheet) {
  const plate = createPlate(
    createOutline(
      [
        [-62, -102],
        [62, -102],
        [98, -40],
        [98, 42],
        [62, 104],
        [-62, 104],
        [-98, 42],
        [-98, -40],
      ],
      [50, 50, 60, 60, 50, 50, 60, 60],
      [createHole(getOval(70, 82), 0)],
    ),
    9,
    2.6,
    10,
    3,
  )
    .translate(0, 0, -2)
    .applyMatrix4(LEVER);
  const ring = createTube(
    getOval(71.5, 83.5).map(([right, up]): Point => [right, up, 7]),
    1.8,
    { isClosed: true, segments: 10, up: [0, 0, 1] },
  ).applyMatrix4(LEVER);
  const ball = createRing(
    Array.from({ length: 17 }, (_, index): Spot => {
      const angle = MathUtils.lerp(-1.2, 1.05, index / 16);
      return [24.5 * Math.cos(angle), 24.5 * Math.sin(angle)];
    }),
    48,
  ).applyMatrix4(getFacing(BALL, 82));
  const top = lift(getFacing(BALL, 82), 20.9);
  const badge = createRing(
    [
      [11.3, 0],
      [11, 0.9],
      [6, 1.8],
      [0, 2.1],
    ],
    40,
  ).applyMatrix4(top);
  const edge = createRing(
    [
      [12.9, -0.6],
      [12.6, 1],
      [11.6, 1.3],
      [11.2, 0.4],
    ],
    40,
  ).applyMatrix4(top);
  const neck = createRing(
    [
      [13, -34],
      [12.4, -31],
      [10.5, -24],
      [9.8, -12],
      [10, 0],
      [11.4, 4],
    ],
    40,
  ).applyMatrix4(getFacing([0, 575, -179], 88));

  labels.print(
    lift(top, 2),
    [0, 0, 20, 20],
    (context) => {
      ['1', '3', '5'].forEach((gear, index) =>
        write(context, gear, 5 * index - 7, -5.6, 3.6),
      );
      ['2', '4', '6', 'R'].forEach((gear, index) =>
        write(context, gear, 5 * index - 7, 5.8, 3.6),
      );
      context.lineWidth = 0.55;
      context.beginPath();

      for (const right of [-7, -2, 3]) {
        context.moveTo(right, -3);
        context.lineTo(right, 3);
      }
      context.moveTo(-7, 0);
      context.lineTo(8, 0);
      context.lineTo(8, 3);
      context.stroke();
    },
    2.5,
  );

  return {
    badge,
    bright: [ring, edge],
    leather: [createGearBoot(), ball],
    neck,
    plate,
    seams: [
      ...[-38, 212].flatMap((degrees) =>
        [-3.2, 3.2].map((shift) => createBootSeam(degrees, shift)),
      ),
      ...[-1, 1].map(createBallSeam),
    ],
  };
}

function createGripField(start: Point, end: Point) {
  const [from, to] = [new Vector3(...start), new Vector3(...end)];
  const along = to.clone().sub(from);
  const length = along.length();
  along.normalize();
  const place = new Vector3();

  return (left: number, up: number, forward: number) => {
    place.set(left, up, forward).sub(from);
    const distance = MathUtils.clamp(place.dot(along), 0, length);
    const radius = 14.4 + 0.9 * Math.cos((distance / length) * 2 * Math.PI);
    return Math.max(
      place.addScaledVector(along, -place.dot(along)).length() - radius,
      -distance - 4,
    );
  };
}

/** A grip of leather, then a loose piece down to the console. */
function createHandbrake() {
  const start: Point = [-68, 548, -344];
  const end: Point = [-68, 607, -214];
  const grip = createSolid(
    createGripField(start, end),
    new Box3(new Vector3(-90, 520, -365), new Vector3(-46, 632, -190)),
    { cell: 2.5 },
  );
  const direction = new Vector3(...end).sub(new Vector3(...start)).normalize();
  const tip = new Matrix4()
    .makeRotationX(-Math.asin(direction.y))
    .setPosition(...end);
  const collar = createRing(
    [
      [14.4, 0],
      [14.4, 9],
      [13, 11.5],
      [8, 12.5],
      [6.6, 11.5],
    ],
    32,
  ).applyMatrix4(tip);
  const button = createRing(
    [
      [6, 8],
      [6, 17],
      [5, 18.6],
      [0, 19.4],
    ],
    24,
  ).applyMatrix4(tip);
  const top = (ratio: number, side: number): Point => {
    const [left, up, forward] = [0, 1, 2].map((axis) =>
      MathUtils.lerp(start[axis], end[axis], ratio),
    );
    return [
      left + 2.6 * side,
      up + 15.1 * direction.z,
      forward - 15.1 * direction.y,
    ];
  };

  return {
    dark: [collar, button],
    leather: [grip, createLooseLeather(start)],
    seams: [
      ...[-1, 1].map((side) =>
        createStitches(
          [0.08, 0.5, 0.97].map((ratio) => top(ratio, side)),
          () => new Vector3(0, direction.z, -direction.y),
          { gap: 1.8, length: 4.4, slant: 0.8 * side },
        ),
      ),
      ...[-4, 4].map((shift) =>
        createStitches(
          Array.from({ length: 14 }, (_, index): Point => {
            const [left, up, forward] = getLoosePoint(
              start,
              Math.PI / 2 + shift / 26,
              index / 13,
            );
            return [left, up + 0.5, forward];
          }),
          () => new Vector3(0, 1, -0.3).normalize(),
        ),
      ),
    ],
  };
}

function createLooseLeather(start: Point): BufferGeometry {
  return createSurface(
    Array.from({ length: 48 }, (_, index) =>
      Array.from({ length: 40 }, (_row, row) =>
        getLoosePoint(start, (index / 48) * 2 * Math.PI, row / 39),
      ),
    ),
    { isRound: true },
  );
}

/** At the left of the keys, from the dashboard to the console: its points go to the nose, and up. */
function createWall(): BufferGeometry {
  return createPlate(
    createOutline(
      [
        [60, 462],
        [60, 604],
        [-8, 596],
        [-36, 560],
        [-122, 462],
      ],
      [0, 4, 10, 14, 0],
    ),
    17,
    5,
    6,
    4,
  ).applyMatrix4(getPlacement(new Vector3(105, 0, 0), new Vector3(-1, 0, 0)));
}

/** At an angle from the right, and a height from 0 to 1: leather with deep folds. */
function getBootPoint(angle: number, height: number): Point {
  const rise = height ** 1.5;
  const fold =
    7 *
    Math.sin(Math.PI * Math.min(height * 1.05, 1)) ** 0.8 *
    Math.sin(5 * angle + 5 * height + 1.3 * Math.sin(2 * angle)) *
    (0.65 + 0.35 * Math.sin(3 * angle + 1));
  const size = MathUtils.lerp(1, 0.17, 1 - (1 - height) ** 1.25);

  return [
    (66 * size + fold) * Math.cos(angle),
    (78 * size + fold) * Math.sin(angle) + 2 * rise,
    -7 + 84 * rise + 9 * Math.sin(Math.PI * height) * Math.cos(2 * angle) ** 2,
  ];
}

/** Around the line that goes down to the console, from 0 at the grip to 1. */
function getLoosePoint(
  [left, up, forward]: Point,
  angle: number,
  ratio: number,
): Point {
  const fold =
    2.8 *
    Math.sin(Math.PI * ratio) *
    Math.sin(ratio * 21 + 2 * Math.sin(angle));
  const width = MathUtils.lerp(15.5, 31, ratio ** 0.8) + fold;
  const height = MathUtils.lerp(15.5, 21, ratio) + fold;
  const sag = 8 * Math.sin(Math.PI * ratio);

  return [
    left + 3 * ratio + width * Math.cos(angle),
    Math.max(up - 62 * ratio - sag + height * Math.sin(angle), 470),
    forward + 6 - 122 * ratio,
  ];
}

function getOval(width: number, height: number): Spot[] {
  return createCurve(
    createCircle(1, 24).map(([right, up]): Point => {
      const size = (Math.abs(right) ** 2.3 + Math.abs(up) ** 2.3) ** (-1 / 2.3);
      return [width * right * size, height * up * size, 0];
    }),
    60,
    true,
  ).map(([right, up]): Spot => [right, up]);
}
