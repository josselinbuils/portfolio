import {
  type BufferGeometry,
  CatmullRomCurve3,
  MathUtils,
  Matrix4,
  Vector3,
} from 'three';

import { type VehicleNode } from '../../createGlb';
import { type Point } from '../../rider/fields';
import { type LabelSheet } from '../LabelSheet';
import {
  createCurve,
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  createSection,
  createSurface,
  createSweep,
  createTube,
  getFacing,
  getPlacement,
  lift,
  withTwins,
} from '../shapes';
import { COLORS } from './colors';
import { drawDots } from './symbols';

/** The edge of the glass, from the foot of the left pillar to the middle of the roof, and the one of the door or of the roof. */
const EDGES: [glass: Point, side: Point][] = [
  [
    [676, 812, 288],
    [737, 812, 146],
  ],
  [
    [658, 868, 240],
    [707, 860, 108],
  ],
  [
    [642, 918, 196],
    [690, 896, 58],
  ],
  [
    [629, 957, 150],
    [673, 936, 4],
  ],
  [
    [617, 989, 100],
    [655, 977, -46],
  ],
  [
    [604, 1020, 50],
    [637, 1019, -98],
  ],
  [
    [588, 1053, 0],
    [618, 1061, -150],
  ],
  [
    [566, 1087, -48],
    [596, 1093, -188],
  ],
  [
    [538, 1113, -78],
    [565, 1112, -200],
  ],
  [
    [500, 1128, -91],
    [515, 1126, -202],
  ],
  [
    [440, 1138, -93],
    [448, 1137, -202],
  ],
  [
    [360, 1146, -91],
    [360, 1147, -202],
  ],
  [
    [200, 1156, -87],
    [200, 1158, -202],
  ],
  [
    [0, 1161, -85],
    [0, 1163, -202],
  ],
];
/** Along them, the last one is the middle of the roof. */
const [GLASS, SIDE] = [0, 1].map(
  (edge) =>
    new CatmullRomCurve3(
      [
        ...EDGES,
        [
          [-200, 1156, -87],
          [-200, 1158, -202],
        ] as const,
      ].map((pair) => new Vector3(...pair[edge])),
    ),
);
const MIDDLE = 1 - 1 / EDGES.length;

/** Where the inside mirror is, and where it looks: halfway between the driver and the rear window. */
const MIRROR = { at: [0, 1090, -98] as Point, lean: -5.4, turn: -21 };

/** The pillars, the ceiling, and what is fixed on them. */
export function createFrame(labels: LabelSheet): VehicleNode[] {
  const trim = createTrim();
  const rail = createRail();
  const seal = createSeal();
  const glassSeal = createTube(
    GLASS.getPoints(80).map((point) => point.toArray()),
    8,
    { segments: 6 },
  );
  const post = createPost();
  const visor = createVisor();
  const latch = createLatch();

  return [
    {
      name: 'body',
      parts: [
        createPart(
          'softPlastic',
          COLORS.soft,
          ...withTwins(trim, rail, ...visor.soft),
        ),
        createPart(
          'hardPlastic',
          COLORS.hard,
          ...withTwins(post, ...visor.hard, latch, ...createSpeakers(labels)),
          ...createMirrorFoot(),
        ),
        createPart('rubber', COLORS.rubber, ...withTwins(seal, glassSeal)),
        createPart('headliner', COLORS.felt, ...createCeiling()),
        createPart('gloss', COLORS.gloss, createMirrorShell()),
      ],
      position: new Vector3(),
    },
    {
      name: 'mirror',
      parts: [
        createPart(
          'mirror',
          '#c9d2d6',
          createPlate(createOutline(createRectangle(239, 58), 15), 2, 0.5, 8)
            .translate(0, 0, 0.5)
            .applyMatrix4(getFacing(MIRROR.at, MIRROR.lean, MIRROR.turn)),
        ),
      ],
      position: new Vector3(...MIRROR.at).multiplyScalar(0.001),
    },
  ];
}

/** Flat pieces of felt, with a gap between them. */
function createCeiling(): BufferGeometry[] {
  return [
    [-196, -621, 512],
    [-629, -766, 506],
    [-774, -946, 470],
  ].map(([front, back, halfWidth]) => {
    const shape = (count: number, start: number, end: number) => [
      start,
      start,
      ...Array.from({ length: count + 1 }, (_, index) =>
        MathUtils.lerp(start, end, index / count),
      ),
      end,
      end,
    ];
    const getEdge = (index: number, count: number) =>
      [9, 2, 0][Math.min(index, count - 1 - index, 2)];
    const forwards = shape(12, front, back);
    const lefts = shape(24, halfWidth, -halfWidth);

    // The edges are round
    return createSurface(
      forwards.map((forward, row) =>
        lefts.map((left, column): Point => {
          const edge = Math.max(
            getEdge(row, forwards.length),
            getEdge(column, lefts.length),
          );
          const inset = (index: number, count: number) =>
            [0, 0.5, 3][Math.min(index, count - 1 - index, 2)];
          return [
            left - Math.sign(left) * inset(column, lefts.length),
            getCeiling(left, forward) + edge,
            forward -
              Math.sign(forward - (front + back) / 2) *
                inset(row, forwards.length),
          ];
        }),
      ),
    );
  });
}

/** What holds the roof closed. */
function createLatch(): BufferGeometry {
  const at = new Vector3(470, 1131, -172);

  return createPlate(
    createOutline(createRectangle(61, 37), 5, [
      createHole(createRectangle(36, 19, [0, -1]), 4),
    ]),
    16,
    3,
  ).applyMatrix4(
    getPlacement(at, new Vector3(0.12, -0.8, -0.6), new Vector3(0, 0, 1)),
  );
}

function createMirrorFoot(): BufferGeometry[] {
  const shroud = createSweep(
    createCurve(
      [
        [0, 1168, -84],
        [0, 1150, -76],
        [0, 1128, -72],
        [0, 1112, -78],
      ],
      14,
    ),
    createSection(createOutline(createRectangle(66, 34), 12), 5),
    { getSize: (ratio) => 1.25 - 0.5 * ratio, up: [0, 0, -1] },
  );
  const arm = createTube(
    [
      [0, 1120, -76],
      [3, 1094, -84],
    ],
    9,
    { segments: 20, up: [0, 0, 1] },
  );
  const camera = createPlate(
    createOutline(createRectangle(62, 66), 10),
    30,
    5,
  ).applyMatrix4(getFacing([-62, 1136, -42], -34));

  return [shroud, arm, camera];
}

function createMirrorShell(): BufferGeometry {
  return createPlate(
    createOutline(
      [
        [-123, -34],
        [-26, -34.5],
        [-22, -38],
        [22, -38],
        [26, -34.5],
        [123, -34],
        [126, 34.5],
        [-126, 34.5],
      ],
      [18, 3, 3, 3, 3, 18, 18, 18],
      [createHole(createRectangle(240, 59), 15)],
    ),
    9,
    1.6,
    8,
  )
    .translate(0, 0, -6)
    .applyMatrix4(getFacing(MIRROR.at, MIRROR.lean, MIRROR.turn));
}

/** Of the small window in front of the door. */
function createPost(): BufferGeometry {
  return createSweep(
    createCurve(
      [
        [727, 815, -8],
        [712, 850, -16],
        [690, 902, -28],
        [662, 966, -46],
        [648, 996, -56],
      ],
      12,
    ),
    createSection(
      createOutline(
        [
          [-17, -5],
          [-3, -5],
          [-1.5, -2.5],
          [1.5, -2.5],
          [3, -5],
          [17, -5],
          [17, 6],
          [-17, 6],
        ],
        1.6,
      ),
      2,
    ),
    { getSize: (ratio) => 1 - 0.14 * ratio, up: [0.9, 0.42, 0] },
  );
}

/** Between the ceiling and the side windows. */
function createRail(): BufferGeometry {
  const forwards = Array.from({ length: 19 }, (_, index) => -190 - 42 * index);

  return createSurface(
    forwards.map((forward) => {
      const inner = getCeiling(508, forward) + 6;
      const ratio = (forward + 400) / 300;
      const outer = 1117 - 9 * ratio * ratio;

      return [
        [506, inner],
        [512, inner - 6],
        [522, MathUtils.lerp(inner, outer, 0.18) - 5],
        [545, MathUtils.lerp(inner, outer, 0.5) - 5],
        [566, MathUtils.lerp(inner, outer, 0.8) - 4],
        [577, outer - 2],
        [583, outer + 3],
      ].map(([left, up]): Point => [left, up, forward]);
    }),
  );
}

/** A round rubber along the side window. */
function createSeal(): BufferGeometry {
  const pillar = Array.from({ length: 8 }, (_, index) =>
    SIDE.getPoint((index + 0.1) / EDGES.length).toArray(),
  ).map(([left, up, forward]): Point => [left, up, forward - 3]);

  return createTube(
    createCurve(
      [
        ...pillar,
        [586, 1108, -235],
        [583, 1115, -300],
        [582, 1117, -400],
        [584, 1113, -540],
        [587, 1102, -680],
        [592, 1092, -722],
      ],
      60,
    ),
    8,
    { segments: 10 },
  );
}

/** Round holes at the foot of the pillars. */
function createSpeakers(labels: LabelSheet): BufferGeometry[] {
  const { at, normal } = getTrimPoint(0.137, 0.58);
  const place = getPlacement(at, normal);
  labels.print(lift(place, 1.5), [0, 0, 37, 37], (context) =>
    drawDots(context, 17.5, 2.1, '#050505'),
  );

  return [
    createRing(
      [
        [21.5, -4],
        [21.5, 0.2],
        [20.8, 1],
        [20, 0.4],
        [19.4, 0.4],
        [18.8, 1.3],
        [0, 1.5],
      ],
      40,
    ).applyMatrix4(place),
  ];
}

/** From the glass to the door and to the ceiling, a bit round. */
function createTrim(): BufferGeometry {
  const count = 90;
  const shares = [
    0, 0, 0.02, 0.06, 0.12, 0.2, 0.35, 0.5, 0.65, 0.8, 0.88, 0.94, 0.98, 1, 1,
  ];

  return createSurface(
    Array.from({ length: count + 1 }, (_, index) =>
      shares.map((share, column) => {
        const { at } = getTrimPoint((index / count) * MIDDLE, share);
        const isEnd = column === 0 || column === shares.length - 1;
        // Closed at both ends
        return at.add(new Vector3(0, isEnd ? 14 : 0, 0)).toArray();
      }),
    ),
  );
}

/** Folded against the roof: its front edge is at the bottom of its outline. */
function createVisor() {
  const back = new Vector3(0, 0.1, -1).normalize();
  const right = new Vector3(-1, 0.06, 0).normalize();
  const place = new Matrix4()
    .makeBasis(right, back, new Vector3().crossVectors(right, back))
    .setPosition(250, getCeiling(250, -216) - 3.5, -216);
  const plate = createPlate(
    createOutline(
      [
        [-160, -40],
        [-158, -44],
        [-138, -44],
        [-134, -33],
        [-112, -33],
        [-107, -44],
        [107, -44],
        [112, -33],
        [134, -33],
        [138, -44],
        [158, -44],
        [160, 44],
        [-160, 44],
      ],
      [2, 8, 6, 6, 6, 6, 6, 6, 6, 6, 14, 18, 18],
    ),
    13,
    5.5,
    6,
  );
  const rod = createTube(
    [
      [-144, -38.5, 6.5],
      [-102, -38.5, 6.5],
    ],
    3.6,
    { segments: 12, up: [0, 0, 1] },
  );
  const clip = createTube(
    [
      [102, -38.5, 6.5],
      [144, -38.5, 6.5],
    ],
    3.2,
    { segments: 12, up: [0, 0, 1] },
  );
  const bases = [-123, 123].map((across) =>
    createPlate(
      createOutline(createRectangle(18, 17, [across, -43]), 4),
      11,
      3,
    ).translate(0, 0, -2),
  );

  return {
    hard: [rod, clip, ...bases].map((shape) => shape.applyMatrix4(place)),
    soft: [plate.applyMatrix4(place)],
  };
}

/** Of the lowest part of the roof, which is higher in its middle. */
function getCeiling(left: number, forward: number): number {
  const side = Math.abs(left);

  return (
    1183 -
    0.00036 * (forward + 440) ** 2 -
    12 * (side / 300) ** 2 -
    26 * (Math.max(side - 440, 0) / 100) ** 2
  );
}

function getTrimPoint(ratio: number, share: number) {
  const glass = GLASS.getPoint(ratio);
  const side = SIDE.getPoint(ratio);
  const across = new Vector3().subVectors(side, glass);
  const along = GLASS.getTangent(ratio);
  const normal = new Vector3().crossVectors(along, across).normalize();
  const dome = 1 - Math.abs(2 * share - 1) ** 3.5;
  const at = glass
    .lerp(side, 0.05 + 0.93 * share)
    .addScaledVector(normal, 3 + 9 * dome);

  return { at, normal };
}
