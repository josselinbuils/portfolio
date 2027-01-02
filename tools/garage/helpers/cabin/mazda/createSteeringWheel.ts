import {
  Box3,
  type BufferGeometry,
  CylinderGeometry,
  MathUtils,
  Matrix4,
  Vector3,
} from 'three';

import { type VehicleNode } from '../../createGlb';
import { type Field, intersect, type Point } from '../../rider/fields';
import { LabelSheet } from '../LabelSheet';
import {
  createCircle,
  createCurve,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  createSection,
  createSolid,
  createStitches,
  createSurface,
  createSweep,
  createTwin,
  getFacing,
  lift,
  type Spot,
} from '../shapes';
import { COLORS } from './colors';
import { drawSymbol, SYMBOLS, write } from './symbols';

/** Higher than in the project: as low as that, it would hide the dials. */
const CENTER: Point = [360, 774, -107];
const LEAN = 25.2;
/** Of the middle of the leather, and of its section. */
const RIM = { depth: 15, radius: 166.5, width: 16.5 };
/** From the top, where the pieces of leather meet, in degrees. */
const JOINTS = [38, 149, 211, 322];
/** From the top too: where the thread shows. */
const SEAMS = [
  [-70, 70],
  [99, 166],
  [194, 261],
];

const PLACE = getFacing(CENTER, LEAN);

/** With its spokes, its keys and what is around its column. */
export function createSteeringWheel(bodyLabels: LabelSheet): VehicleNode[] {
  const labels = new LabelSheet(512);
  const keys = [createLeftKeys(labels), createRightKeys(labels)];
  const leg = createLeg();
  const spoke = createSpoke();
  labels.print(lift(PLACE, 4.6), [0, -50, 11, 8], (context) =>
    drawSymbol(context, SYMBOLS.horn, 0, 0, 8, { color: '#3c3c3d' }),
  );
  labels.print(lift(PLACE, -1.6), [0, -132, 24, 12], (context) => {
    context.fillStyle = '#55575a';
    write(context, 'SRS', 0, -2.4, 4.6, { weight: 700 });
    write(context, 'AIRBAG', 0, 2.6, 4.2, { weight: 700 });
  });

  const wheel = [
    createPart('leather', COLORS.leather, createRim()),
    createPart('rubber', COLORS.black, ...JOINTS.map(createJoint)),
    createPart('stitch', COLORS.thread, ...SEAMS.flatMap(createSeam)),
    createPart('softPlastic', COLORS.hard, createHub()),
    createPart(
      'silver',
      COLORS.silver,
      spoke,
      createTwin(spoke),
      leg,
      createTwin(leg),
      createPlate(
        createOutline(
          [
            [-16, -151],
            [16, -151],
            [18.5, -124],
            [-18.5, -124],
          ],
          3,
        ),
        5,
        1.2,
      ).translate(0, 0, -6.6),
      createArc(),
    ),
    createPart(
      'hardPlastic',
      COLORS.key,
      ...keys.flat(),
      createPlate(
        createOutline([
          [-22, -126],
          [22, -126],
          [34, -62],
          [-34, -62],
        ]),
        6,
      ).translate(0, 0, -20),
    ),
    createPart('gloss', COLORS.gloss, ...[-1, 1].map(createKeyPanel)),
    createPart('chrome', COLORS.chrome, ...createEmblem()),
  ];
  const place = PLACE.clone().scale(new Vector3(0.001, 0.001, 0.001));
  place.setPosition(new Vector3(...CENTER).multiplyScalar(0.001));

  for (const { geometry } of wheel) {
    // It is already in metres
    geometry.scale(1000, 1000, 1000).applyMatrix4(place);
  }
  return [
    {
      name: 'steering wheel',
      parts: [...wheel, labels.getPart()],
      position: new Vector3(...CENTER).multiplyScalar(0.001),
    },
    createColumn(bodyLabels),
  ];
}

/** Silver, above the hub. */
function createArc(): BufferGeometry {
  return createSweep(
    Array.from({ length: 41 }, (_, index): Point => {
      const angle = Math.PI * (0.18 + (0.64 * index) / 40);
      return [74 * Math.cos(angle), 74 * Math.sin(angle), -9];
    }),
    createSection(createOutline(createRectangle(8, 7), 3.4), 3),
    { up: [0, 0, 1] },
  );
}

function createColumn(labels: LabelSheet): VehicleNode {
  const field: Field = (x, y, z) => {
    const spread = MathUtils.smoothstep(-z, 20, 120);
    const [width, height] = [56 + 12 * spread, 46 + 8 * spread];
    const shell =
      ((Math.abs(x / width) ** 2.8 + Math.abs(y / height) ** 2.8) ** (1 / 2.8) -
        1) *
      height;
    const joint = intersect(Math.abs(y + 6) - 0.9, -shell - 1.5, 0.1);

    return Math.max(
      intersect(shell, Math.max(z + 32, -z - 210), 9),
      -Math.min(joint, 1),
    );
  };
  const cover = createSolid(
    field,
    new Box3(new Vector3(-76, -64, -214), new Vector3(76, 64, -28)),
    { cell: 3, error: 0.1 },
  ).applyMatrix4(PLACE);
  const stalks = [-1, 1].map((side) => {
    const place = getFacing([360 - side * 52, 757, -24], 8).multiply(
      new Matrix4().makeRotationY((side * Math.PI) / 2),
    );
    return createRing(
      [
        [7, 0],
        [8, 34],
        [11, 44],
        [12, 50],
        [12, 66],
        [11.4, 66.4],
        [11.4, 67.4],
        [13, 68],
        [13.5, 84],
        [12.8, 84.4],
        [12.8, 85.4],
        [14, 86],
        [15, 112],
        [14, 117],
        [11, 119],
        [0, 119.4],
      ],
      40,
    ).applyMatrix4(place);
  });
  for (const [side, drawSigns] of [
    [1, drawLightSigns],
    [-1, drawWiperSigns],
  ] as const) {
    const sleeve = new CylinderGeometry(15.1, 15.1, 52, 6, 1, true, -0.66, 1.32)
      .rotateZ(Math.PI / 2)
      .applyMatrix4(getFacing([360 + side * 144, 757, -24], 8));
    labels.wrap(sleeve, [20, 52], drawSigns, 1.5);
  }

  return {
    name: 'body',
    parts: [createPart('hardPlastic', COLORS.hard, cover, ...stalks)],
    position: new Vector3(),
  };
}

function createEmblem(): BufferGeometry[] {
  const half: Spot[] = [
    [26.6, 9.4],
    [18, 8.6],
    [10, 5.6],
    [4, 0.6],
    [0, -5.4],
  ];
  const low: Spot[] = [
    [0, -12.4],
    [3, -8.6],
    [7, -4.6],
    [14, -0.6],
    [27.4, 2],
  ];
  const flip = (spots: Spot[]) =>
    spots
      .slice(0, -1)
      .toReversed()
      .map(([right, up]): Spot => [-right, up]);
  const wings = createPlate(
    createOutline(
      [
        ...half,
        ...flip(half),
        ...low
          .slice(1)
          .toReversed()
          .map(([right, up]): Spot => [-right, up]),
        ...low,
      ],
      1.5,
    ),
    4.6,
    2.2,
    8,
    4,
  ).translate(0, 0, 3.2);
  const ring = createSweep(
    Array.from({ length: 72 }, (_, index): Point => {
      const angle = (index / 72) * 2 * Math.PI;
      return [27 * Math.cos(angle), 21.5 * Math.sin(angle), 5.4];
    }),
    createCircle(2.1, 10),
    { isClosed: true, up: [0, 0, 1] },
  );
  return [ring, wings];
}

/** Domed, with a flat dish in the middle. */
function createHub(): BufferGeometry {
  return createRing(
    [
      [71, -34],
      [72.5, -14],
      [72, -9.5],
      [70, -5.5],
      [66, -2.4],
      [58, 1],
      [49, 3.8],
      [43, 5],
      [40.5, 4.9],
      [38, 4],
      [34, 3.9],
      [20, 4.5],
      [0, 4.7],
    ],
    96,
  );
}

/** Between two pieces of leather. */
function createJoint(degrees: number): BufferGeometry {
  const rows = [-0.0028, 0.0028].map((shift) =>
    createRimSection(MathUtils.degToRad(degrees) + shift, 0.12),
  );
  return createSurface(rows, { isTube: true });
}

function createKey(corners: Spot[]): BufferGeometry {
  return createPlate(createOutline(corners, 1.5), 5, 1.1, 3).translate(
    0,
    0,
    -10.5,
  );
}

/** The gloss hole that the keys are in. */
function createKeyPanel(side: number): BufferGeometry {
  return createPlate(
    createOutline(
      [
        [-130, 0],
        [-128, 21],
        [-64, 37],
        [-64, -10],
      ].map(([right, up]): Spot => [side < 0 ? right : -right, up]),
      3,
    ),
    3,
  ).translate(0, 0, -12);
}

/** Of the radio and of the telephone. */
function createLeftKeys(labels: LabelSheet): BufferGeometry[] {
  const keys = [
    createKey([
      [-126.5, 2.8],
      [-125.2, 17.8],
      [-101.6, 23.8],
      [-101.6, -2],
    ]),
    createKey([
      [-100.2, 15],
      [-100.2, 24.2],
      [-71, 31.6],
      [-74, 18.6],
    ]),
    createKey([
      [-100.2, 6],
      [-100.2, 13.8],
      [-74, 17.4],
      [-75, 6.6],
    ]),
    createKey([
      [-100.2, -2.2],
      [-100.2, 4.8],
      [-75, 5.4],
      [-75, -6],
    ]),
    createKey([
      [-130, -20],
      [-131, -7],
      [-104, -10],
      [-103, -21],
    ]),
    createKey([
      [-102, -21],
      [-103, -10],
      [-77, -14],
      [-76, -24],
    ]),
  ];
  labels.print(lift(PLACE, -5.4), [-104, 6, 58, 60], (context) => {
    // From the middle of the panel
    const draw = (path: string, right: number, up: number, size = 7) =>
      drawSymbol(context, path, right + 104, 6 - up, size);
    draw(SYMBOLS.louder, -113.5, 17.4);
    draw(SYMBOLS.talk, -113.5, 10.2);
    draw(SYMBOLS.quieter, -113.5, 3);
    draw(SYMBOLS.next, -87, 22);
    write(context, 'INFO', -87 + 104, 6 - 11, 5);
    draw(SYMBOLS.previous, -87, 0.6);
    draw(SYMBOLS.phone, -117, -14);
    draw(SYMBOLS.phoneDown, -90, -17);
  });

  return keys;
}

/** One of the two that go down. */
function createLeg(): BufferGeometry {
  return createPlate(
    createOutline(
      [
        [23, -64],
        [40, -64],
        [25.5, -152],
        [15, -152],
      ],
      1,
    ),
    12,
    3.6,
    8,
    4,
  ).translate(0, 0, -15);
}

/** Of the cruise control. */
function createRightKeys(labels: LabelSheet): BufferGeometry[] {
  const keys = [
    createKey([
      [126.5, 2.8],
      [125.2, 17.8],
      [101.6, 23.8],
      [101.6, -2],
    ]),
    createKey([
      [100.2, -2.2],
      [100.2, 24.2],
      [71, 31.6],
      [75, -6],
    ]),
  ];
  labels.print(lift(PLACE, -5.4), [104, 13, 58, 46], (context) => {
    const x = (right: number) => right - 104;
    write(context, 'MODE', x(87.5), 13 - 21.6, 4.8);
    drawSymbol(context, SYMBOLS.cruise, x(87.5), 13 - 11.6, 8);
    write(context, 'OFF/CAN', x(87.6), 13 - 0.8, 4.3);
    write(context, 'RES/+', x(113.4), 13 - 15.4, 4.8);
    write(context, 'SET/−', x(113.4), 13 - 4, 4.8);
    context.fillRect(x(104), 13 - 9.9, 19, 0.35);
  });

  return keys;
}

/** The leather, a bit thicker under the thumbs and where the spokes start. */
function createRim(): BufferGeometry {
  const count = 144;

  return createSurface(
    Array.from({ length: count }, (_, index) =>
      createRimSection((index / count) * 2 * Math.PI),
    ),
    { isRound: true, isTube: true },
  );
}

/** At an angle from the top, clockwise. */
function createRimSection(angle: number, margin = 0): Point[] {
  const near = (degrees: number, range: number) =>
    Math.exp(
      -(
        ((MathUtils.euclideanModulo(
          MathUtils.radToDeg(angle) - degrees + 180,
          360,
        ) -
          180) /
          range) **
        2
      ),
    );
  const thumb = 2.6 * (near(58, 11) + near(302, 11));
  const spoke = 11 * (near(86, 9) + near(274, 9)) + 3 * near(180, 9);

  return createCircle(1, 22).map(([right, out]): Point => {
    const isInner = right < 0;
    // Flatter behind
    const depth = out < 0 ? 0.9 * RIM.depth : RIM.depth;
    const width = RIM.width + (isInner ? thumb + spoke * (1 - out * 0.3) : 0);
    const size = (Math.abs(right) ** 2.2 + Math.abs(out) ** 2.2) ** (-1 / 2.2);
    const radius = RIM.radius + right * size * (width + margin);

    return [
      radius * Math.sin(angle),
      radius * Math.cos(angle),
      out * size * (depth + margin),
    ];
  });
}

/** Slanted stitches on both sides of a joint, along the inner edge. */
function createSeam([start, end]: number[]): BufferGeometry[] {
  const count = Math.ceil((end - start) / 4);

  return [-1, 1].map((side) => {
    const line = Array.from({ length: count + 1 }, (_, index): Point => {
      const section = createRimSection(
        MathUtils.degToRad(start + ((end - start) * index) / count),
        0.1,
      );
      // The inner edge, a bit towards the driver
      const [a, b] = [section[9], section[10]];
      const ratio = 0.5 - 0.3 * side;
      return [0, 1, 2].map((axis) =>
        MathUtils.lerp(a[axis], b[axis], ratio),
      ) as Point;
    });
    return createStitches(
      createCurve(line, 2 * count),
      ({ x, y }) => new Vector3(-x, -y, 75).normalize(),
      { gap: 1.9, length: 3.6, slant: 0.7 * side, width: 0.8 },
    );
  });
}

/** The silver frame around the keys at the left. */
function createSpoke(): BufferGeometry {
  return createPlate(
    createOutline(
      [
        [-150, -6],
        [-146, 24],
        [-102, 36.5],
        [-50, 53],
        [-60, -16],
      ],
      [3, 8, 20, 2, 2],
      [
        createOutline(
          [
            [-128.5, 1.5],
            [-127, 19.5],
            [-58, 37],
            [-58, -9],
          ],
          3,
        ),
      ],
    ),
    9,
    3.2,
    8,
    4,
  ).translate(0, 0, -12);
}

function drawLightSigns(context: CanvasRenderingContext2D): void {
  write(context, 'AUTO', 14, -5.6, 4.4);
  drawSymbol(context, SYMBOLS.beam, 14, 0, 5);
  context.beginPath();
  context.arc(14, 5.6, 1.5, 0, 2 * Math.PI);
  context.lineWidth = 0.5;
  context.stroke();
  write(context, '◂', 7.4, -5.6, 4);
  write(context, 'OFF', -2, -5.6, 4.4);
  drawSymbol(context, SYMBOLS.beam, -2, 1, 5);
  write(context, '◂', -8, -5.6, 4);
  drawSymbol(context, SYMBOLS.arrowLeft, -18.6, -4.4, 5);
  drawSymbol(context, SYMBOLS.arrowRight, -13.4, -4.4, 5);
}

function drawWiperSigns(context: CanvasRenderingContext2D): void {
  drawSymbol(context, SYMBOLS.wiper, -16, -2, 6);
  write(context, '^', -6, -5.4, 5);
  write(context, 'OFF', -6, -2.6, 4);
  write(context, 'AUTO', -6, 1.8, 4);
  write(context, '—', -6, 5.2, 4);
  write(context, '▸', 0.6, 1.8, 4);
  [0.6, 1.1, 1.6, 2.1].forEach((width, index) =>
    context.fillRect(4.6, 4 - 3.6 * index, width, 2.9),
  );
}
