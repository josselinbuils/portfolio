import { Box3, type BufferGeometry, MathUtils, Vector3 } from 'three';

import { type VehicleNode } from '../../createGlb';
import { type Part } from '../../createParts';
import {
  createBox,
  type Field,
  intersect,
  type Point,
  unite,
} from '../../rider/fields';
import {
  createCurve,
  createHole,
  createOutline,
  createPart,
  createPlate,
  createProfile,
  createRectangle,
  createRing,
  createSolid,
  createStitches,
  createTube,
  getFacing,
  type Spot,
} from '../shapes';
import { COLORS } from './colors';

/** Where the vents are, and how much their blades are turned. */
const VENTS: { at: Point; turn: number }[] = [
  { at: [601, 757, 10], turn: 0.1 },
  { at: [133, 772, 10], turn: -0.25 },
  { at: [-601, 757, 10], turn: 0.4 },
];
const VENT_LEAN = 12;
const VENT_RADIUS = 46;
/** Above the dials: its middle, and how thick it is. */
const HOOD = { middle: 360, thickness: 11 };
/** What the dials are fixed on. */
const DIAL_LEAN = 15;

/** From the front edge to the windscreen and back: to the nose, and up. */
const PAD = createProfile([
  ...createCurve(
    [
      [26, 737, 0],
      [20, 741, 0],
      [19, 748, 0],
      [23, 762, 0],
      [33, 780, 0],
      [50, 797, 0],
      [75, 813, 0],
      [110, 825, 0],
      [160, 834, 0],
      [215, 839, 0],
      [270, 840, 0],
      [330, 838, 0],
      [400, 833, 0],
      [470, 826, 0],
    ],
    70,
  ).map(([forward, up]): Spot => [forward, up]),
  [470, 700],
  [60, 700],
  [60, 737],
]);
const BAND = createProfile(
  createCurve(
    [
      [-8, 663, 0],
      [-24, 680, 0],
      [-27, 704, 0],
      [-18, 727, 0],
      [8, 736, 0],
      [60, 737, 0],
      [100, 720, 0],
      [100, 680, 0],
      [60, 664, 0],
      [20, 661, 0],
    ],
    60,
    true,
  ).map(([forward, up]): Spot => [forward, up]),
);

/** The top, the vents and the leather below, without what shows something. */
export function createDashboard(): VehicleNode[] {
  const vents = VENTS.map(createVent);
  const grilles = [1, -1].flatMap(createCornerGrille);

  const parts = [
    createPart('softPlastic', COLORS.soft, createPad()),
    createPart('leather', COLORS.leather, createBand()),
    createPart('stitch', COLORS.thread, ...createSeams()),
    createPart(
      'metal',
      COLORS.chrome,
      ...vents.flatMap(({ bright }) => bright),
    ),
    createPart(
      'hardPlastic',
      COLORS.black,
      ...vents.flatMap(({ dark }) => dark),
      ...grilles,
    ),
    ...createMiddle(),
  ];

  return [{ name: 'body', parts, position: new Vector3() }];
}

/** Where the glass ends, to the nose. */
export function getGlassFoot(left: number): number {
  return 467 - 19 * (Math.abs(left) / 300) ** 2.88;
}

/** The leather from one door to the other, cut above the heating. */
function createBand(): BufferGeometry {
  return createSolid(
    (x, y, z) => {
      const notch = intersect(Math.abs(x) - 132, y - 690, 26);
      const end = Math.max(Math.abs(x) - 684, 0);
      return Math.max(intersect(BAND(z - getBandShift(x), y), -notch, 7), end);
    },
    new Box3(new Vector3(-690, 652, -36), new Vector3(690, 746, 132)),
    { cell: 3, error: 0.1 },
  );
}

function createCornerGrille(side: number): BufferGeometry[] {
  const blades = [-24, -16, -8, 0, 8, 16, 24].map((along) => {
    const [right, forward] = [along * 0.45, along * 0.893];
    const reach = Math.sqrt(Math.max(36 ** 2 - along ** 2, 0)) * 0.72;
    const top = 812 + 0.24 * forward - 5;

    return createTube(
      [-1, 1].map((end): Point => [
        side * (600 + right + end * reach * 0.893),
        top,
        138 + forward - end * reach * 0.45,
      ]),
      1.5,
      { segments: 6 },
    );
  });
  const back = createPlate(createOutline(createRectangle(90, 110)), 2);

  return [back.applyMatrix4(getFacing([side * 600, 790, 138], 90)), ...blades];
}

/** The shelf of the screen, and the long vent under it. */
function createMiddle(): Part[] {
  const shelf = createPlate(
    createOutline(
      [
        [-97, 0],
        [-97, 100],
        [182, 100],
        [196, 45],
        [178, 0],
      ],
      [3, 3, 3, 3, 6],
    ),
    9,
    3,
  ).applyMatrix4(getFacing([0, 789.5, 15], 90));
  const outline: Spot[] = [
    [-88, 745],
    [-88, 794],
    [176, 794],
    [196, 788],
    [229, 752],
    [222, 745],
  ];
  const place = getFacing([0, 0, 26]);
  const mouth = createRectangle(262, 34, [56, 770]);
  mouth[2] = [172, 787];
  mouth[1] = [194, 753];
  const frame = createPlate(
    createOutline(
      outline,
      [4, 6, 10, 10, 8, 6],
      [createHole(mouth, [4, 4, 8, 4])],
    ),
    10,
    2,
  ).applyMatrix4(place);
  const key = (width: number, right: number) =>
    createPlate(
      createOutline(createRectangle(width, 30, [right, 770]), 2),
      9,
      1.2,
    ).applyMatrix4(place);
  const blade = (up: number, start: number, end: number) =>
    createPlate(
      createOutline(createRectangle(end - start, 2.6, [(start + end) / 2, up])),
      20,
      1,
    )
      .translate(0, 0, -14)
      .applyMatrix4(place);
  const back = createPlate(
    createOutline(createRectangle(290, 46, [60, 770])),
    2,
  )
    .translate(0, 0, -30)
    .applyMatrix4(place);
  const uprights = Array.from({ length: 11 }, (_, index) =>
    createPlate(
      createOutline(createRectangle(1.4, 34, [48 + 12 * index, 770])),
      12,
    )
      .translate(0, 0, -26)
      .applyMatrix4(place),
  );
  const tab = createPlate(
    createOutline(createRectangle(30, 15, [106, 770]), 2),
    10,
    2,
  )
    .translate(0, 0, -3)
    .applyMatrix4(place);
  const line = createTube(
    [...mouth, mouth[0]].map(([right, up]): Point => [-right, up, 15.8]),
    0.5,
    { segments: 5 },
  );

  return [
    createPart('hardPlastic', COLORS.hard, shelf),
    createPart('gloss', COLORS.gloss, frame),
    createPart(
      'hardPlastic',
      COLORS.key,
      key(25, -63),
      key(54, -22.5),
      key(19, 15),
      blade(777, 28, 176),
      blade(763, 28, 184),
      tab,
    ),
    createPart('hardPlastic', COLORS.black, back, ...uprights),
    createPart('chrome', COLORS.chrome, line),
  ];
}

function createPad(): BufferGeometry {
  const lean = MathUtils.degToRad(VENT_LEAN);
  /** What a shape along the axis of a vent is around each of them. */
  const around = (getDistance: (radius: number, deep: number) => number) =>
    VENTS.map(({ at }): Field => (x, y, z) => {
      const [up, forward] = [y - at[1], z - at[2]];

      return getDistance(
        Math.hypot(x - at[0], up * Math.cos(lean) - forward * Math.sin(lean)),
        up * Math.sin(lean) + forward * Math.cos(lean),
      );
    });
  const pods = around((radius, deep) =>
    intersect(radius - VENT_RADIUS - 5.5, Math.max(12 - deep, deep - 80), 9),
  );
  const holes = around((radius, deep) =>
    Math.max(radius - VENT_RADIUS + 3, deep - 42),
  );
  const getArch = (
    x: number,
    y: number,
    halfWidth: number,
    height: number,
  ): number => {
    const [right, up] = [(x - HOOD.middle) / halfWidth, (y - 744) / height];
    const size = (Math.abs(right) ** 2.3 + Math.abs(up) ** 2.3) ** (1 / 2.3);
    const slope = Math.hypot(right / halfWidth, up / height) / (size || 1);

    return (size - 1) / (slope || 1 / height);
  };
  const isMiddle = createBox([0, 850, 0], [400, 60, 112], 14);

  const field: Field = (x, y, z) => {
    const side = Math.abs(x);
    const edge = 55 * (Math.max(side - 560, 0) / 120) ** 2;
    const foot = getGlassFoot(x) - 5;
    const forward = z > 150 ? 150 + ((z - 150) * 320) / (foot - 150) : z - edge;
    let distance = PAD(forward, y);

    // What the screen stands on is lower, with the edge of the pad at its right
    const flank = -150 - 0.95 * (100 - z);
    const middle = intersect(
      intersect(isMiddle(x, y, z), flank - x, 8),
      x - 96,
      4,
    );
    distance = intersect(distance, -middle, 9);

    const fade = MathUtils.smoothstep(z, 90, 330);
    const hood = intersect(
      getArch(x, y, 189 - 46 * fade, 164 - 76 * fade),
      Math.max(42 + 0.12 * (907 - y) - z, z - 350),
      HOOD.thickness - 2,
    );
    distance = unite(distance, hood, 26);

    for (const pod of pods) {
      distance = unite(distance, pod(x, y, z), 30);
    }
    const cavity = intersect(
      getArch(x, y, 189 - HOOD.thickness, 164 - HOOD.thickness),
      Math.max(
        744 - y,
        z - 108 - (y - 815) * Math.tan(MathUtils.degToRad(DIAL_LEAN)),
      ),
      6,
    );
    distance = intersect(distance, -cavity, 4);

    for (const hole of holes) {
      distance = Math.max(distance, -hole(x, y, z));
    }
    return Math.max(
      intersect(distance, getCornerOpening(x, y, z), 5),
      side - 686,
    );
  };

  return createSolid(
    field,
    new Box3(new Vector3(-692, 722, 4), new Vector3(692, 918, 476)),
    { cell: 3.5, error: 0.3 },
  );
}

/** Two rows at the right of the heating. */
function createSeams(): BufferGeometry[] {
  return [687, 695].map((up) => {
    const rights = [-122, -132, -150, -200, -300, -400, -500, -600, -655];
    const line = rights.map((left): Point => {
      const rise = left > -150 ? ((left + 150) / 28) * (up - 675) : 0;
      return [left, up - rise, getBandFront(up - rise) + getBandShift(left)];
    });
    return createStitches(
      createCurve(line, 60),
      () => new Vector3(0, -0.05, -1),
    );
  });
}

function createVent({ at, turn }: (typeof VENTS)[number]) {
  const place = getFacing(at, VENT_LEAN);
  const blade = createPlate(
    createOutline(createRectangle(1.6, 25, [0, 21])),
    9,
  );
  const blades = Array.from({ length: 4 }, (_, index) =>
    blade
      .clone()
      .rotateZ(turn + (index / 4) * 2 * Math.PI)
      .translate(0, 0, -24),
  );
  const bright = [
    createRing(
      [
        [49.6, -26],
        [50.2, 0],
        [49.8, 4],
        [48.6, 6.6],
        [46.8, 7.6],
        [45, 7],
        [43.4, 5],
        [41.4, 0],
        [40, -6],
      ],
      72,
    ),
    createRing(
      [
        [11, -26],
        [11.4, -17],
        [11, -13.5],
        [9.8, -12.2],
        [8.4, -12],
        [7.6, -13],
      ],
      40,
    ),
  ];
  const dark = [
    createRing(
      [
        [40.4, -4],
        [39, -8],
        [34.6, -18],
        [33.6, -32],
        [0, -32],
      ],
      48,
    ),
    createRing(
      [
        [25.8, -16],
        [25.5, -15],
        [24.5, -15],
        [24.2, -16],
      ],
      48,
    ),
    createRing(
      [
        [7.8, -13.4],
        [6.8, -11.9],
        [0, -11.2],
      ],
      32,
    ),
    ...blades,
  ];

  return {
    bright: bright.map((shape) => shape.applyMatrix4(place)),
    dark: dark.map((shape) => shape.applyMatrix4(place)),
  };
}

/** Where the leather starts at a height, to the nose. */
function getBandFront(up: number): number {
  let forward = -40;

  while (BAND(forward, up) > 0 && forward < 60) {
    forward += 0.25;
  }
  return forward;
}

/** Of the leather, to the nose: it is round from one door to the other. */
function getBandShift(left: number): number {
  return 26 * (Math.abs(left) / 680) ** 2;
}

/** Negative out of the slanted holes near the side windows. */
function getCornerOpening(x: number, y: number, z: number): number {
  const [right, forward] = [Math.abs(x) - 600, z - 138];
  const along = right * 0.45 + forward * 0.893;
  const across = right * 0.893 - forward * 0.45;

  return Math.min(
    21 -
      Math.hypot(
        Math.max(Math.abs(along) - 15, 0),
        Math.max(Math.abs(across) - 2, 0),
      ),
    y - 788,
  );
}
