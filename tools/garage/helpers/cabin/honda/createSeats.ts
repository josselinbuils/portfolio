import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three';

import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { type Probe } from '../bodies';
import { type LabelSheet } from '../LabelSheet';
import {
  createCurve,
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createStitches,
  createSweep,
  createTube,
  getFacing,
  getPlacement,
  type Spot,
  withTwins,
} from '../shapes';
import { BLACK, CHROME, OFF_WHITE } from './colors';

/** From the middle of the seat, and up. */
const BACK_SEAM: Spot[] = [
  [146, 660],
  [150, 790],
  [154, 930],
  [154, 1000],
  [150, 1060],
  [140, 1110],
  [126, 1145],
  [112, 1170],
  [106, 1180],
];
const BELT = '#7a4b3f';
const BELT_LINE = '#5e392f';
/** From the middle of the seat, and to the nose. */
const CUSHION_SEAM: Spot[] = [
  [115, 86],
  [126, 50],
  [139, 0],
  [149, -50],
  [156, -110],
  [160, -200],
  [161, -284],
];
const MIDDLE = 365;
const THREAD = '#d9dbde';

type Surface = { normal: Vector3; point: Point };

/** What is sewn on the front seats, and the belts. */
export function createSeats(
  seat: Probe,
  bench: Probe,
  pillar: Probe,
  labels: LabelSheet,
): Part[] {
  const fromAbove = (x: number, nose: number) =>
    seat([MIDDLE + x, 900, nose], [0, -1, 0])!;
  const fromTop = (x: number, nose: number) =>
    seat([MIDDLE + x, 1400, nose], [0, -1, 0])!;
  const fromFront = (x: number, up: number) =>
    seat([MIDDLE + x, up, 400], [0, 0, -1])!;
  const follow = (line: Spot[], probe: (x: number, at: number) => Surface) =>
    createCurve(
      line.map(([x, at]): Point => [x, at, 0]),
      36,
    ).map(([x, at]) => probe(x, at));
  const sides = [-1, 1].flatMap((side) => [
    [
      ...follow(
        [
          [112 * side, 570],
          [112 * side, 630],
        ],
        fromFront,
      ).filter((_, index) => index % 6 === 0),
      ...follow(
        CUSHION_SEAM.map(([x, nose]) => [side * x, nose]),
        fromAbove,
      ),
    ],
    [
      ...follow(
        BACK_SEAM.map(([x, up]) => [side * x, up]),
        fromFront,
      ),
      ...follow(
        [
          [104 * side, -494],
          [100 * side, -520],
          [97 * side, -546],
        ],
        fromTop,
      ),
    ],
  ]);
  const across = [
    createRow(-157, 157, (x) => fromAbove(x, -178)),
    createRow(-152, 152, (x) => fromFront(x, 967)),
  ];
  const belts = createBelts(bench, pillar);
  const labelSpot = fromFront(212, 1040);
  const label = createPlate(
    createOutline(createRectangle(19, 28), 1.5),
    1.4,
    0.5,
  ).applyMatrix4(
    getPlacement(new Vector3(...labelSpot.point), labelSpot.normal),
  );
  const posts = [-52, 52].map((x) =>
    createTube(
      [
        [MIDDLE + x, 1186, -536],
        [MIDDLE + x, 1222, -546],
      ],
      6,
      { segments: 14, up: [1, 0, 0] },
    ),
  );
  const sleeves = [-52, 52].map((x) =>
    createPlate(
      createOutline(createRectangle(32, 22), 9),
      8,
      2,
      5,
    ).applyMatrix4(getFacing([MIDDLE + x, 1194, -537], 78)),
  );

  printMats(labels);

  return [
    createPart(
      'fabric',
      '#6c7076',
      ...withTwins(
        ...sides.map((line) => createSeam(line, 2.6, 0.7)),
        ...across.map((line) => createSeam(line, 5, 2)),
      ),
    ),
    createPart(
      'stitch',
      THREAD,
      ...withTwins(...[...sides, ...across].map(createThread)),
    ),
    createPart('leather', '#6b3f2b', ...withTwins(label)),
    createPart('chrome', CHROME, ...withTwins(...posts)),
    createPart(
      'hardPlastic',
      BLACK,
      ...withTwins(...sleeves, ...belts.tongues),
    ),
    createPart('hardPlastic', OFF_WHITE, ...withTwins(...belts.guides)),
    createPart('fabric', BELT, ...withTwins(...belts.bands)),
    createPart('fabric', BELT_LINE, ...withTwins(...belts.lines)),
  ];
}

/** Of the driver, and of who sits behind. */
function createBelts(bench: Probe, pillar: Probe) {
  const anchor = pillar([400, 1297, -436], [1, 0, 0])!;
  const guide = getPlacement(new Vector3(...anchor.point), anchor.normal);
  const start = new Vector3(0, -7, 5).applyMatrix4(guide).toArray();
  const inward = anchor.normal.toArray();
  const front = createCurve(
    [
      start,
      [start[0] + 1, 1262, -435.5],
      [start[0] + 10, 1180, -431],
      [start[0] + 24, 1000, -424],
      [start[0] + 46, 800, -414],
      [start[0] + 76, 480, -405],
    ],
    14,
  );
  const rearAnchor = pillar([300, 1335, -1188], [1, 0, 0])!;
  const rear = createCurve(
    [
      rearAnchor.point,
      [590, 1230, -1168],
      ...[1060, 980, 900, 820, 740].map((up, index): Point => {
        const x = [580, 577, 578, 584, 596][index];
        const spot = bench([x, up, -700], [0, 0, -1]);
        return [x, up, spot ? spot.point[2] + 5 : -1100];
      }),
      [624, 680, -1010],
    ],
    24,
  );
  const ahead: Point = [-0.45, 0.1, 0.88];
  const lie = (path: Point[], up: Point, section: Spot[]) =>
    createSweep(path, section, { up });
  const plate = (
    outline: Spot[],
    radius: number | number[],
    depth: number,
    hole?: Spot[],
  ) =>
    createPlate(
      createOutline(outline, radius, hole ? [createHole(hole, 2)] : []),
      depth,
      depth / 3,
      6,
      3,
    );
  const tongue = new Vector3(...front[7]);

  return {
    bands: [
      lie(front, inward, createRectangle(47, 1.3)),
      lie(
        front.map(([x, up, nose]): Point => [x + 4, up, nose - 7]),
        inward,
        createRectangle(47, 1.3),
      ),
      lie(rear, ahead, createRectangle(47, 1.3)),
    ],
    guides: [
      plate(
        [
          [-22, -24],
          [22, -24],
          [47, -12],
          [47, 12],
          [22, 22],
          [-22, 22],
          [-47, 12],
          [-47, -12],
        ],
        [8, 8, 10, 10, 8, 8, 10, 10],
        11,
        createRectangle(54, 6, [0, -8]),
      ),
      plate(createRectangle(31, 82, [0, 52]), 13, 15),
      plate(createRectangle(22, 150, [0, 70]), 8, 5),
    ]
      .map((shape) => shape.applyMatrix4(guide))
      .concat(
        plate(createRectangle(66, 44), 14, 10).applyMatrix4(
          getPlacement(new Vector3(...rearAnchor.point), rearAnchor.normal),
        ),
      ),
    lines: [-13, 0, 13].flatMap((aside) =>
      (
        [
          [front, inward],
          [rear, ahead],
        ] as const
      ).map(([path, up]) => lie(path, up, createRectangle(2, 1.4, [aside, 0]))),
    ),
    tongues: [
      plate(createRectangle(54, 46), 9, 12).applyMatrix4(
        getPlacement(
          tongue.add(new Vector3(...inward).multiplyScalar(-4)),
          new Vector3(...inward),
        ),
      ),
    ],
  };
}

function createRow(
  from: number,
  to: number,
  probe: (x: number) => Surface,
): Surface[] {
  return Array.from({ length: 13 }, (_, index) =>
    probe(MathUtils.lerp(from, to, index / 12)),
  );
}

/** A fold of the cloth, or a pipe in it. */
function createSeam(
  line: Surface[],
  width: number,
  height: number,
): BufferGeometry {
  const { normal } = line[Math.floor(line.length / 2)];

  return createTube(
    createCurve(
      line.map(({ normal: out, point }) =>
        new Vector3(...point)
          .addScaledVector(out, height - width / 2)
          .toArray(),
      ),
      90,
    ),
    width / 2,
    { segments: 8, up: normal.toArray() },
  );
}

/** Next to a seam, away from the middle of the seat. */
function createThread(line: Surface[]): BufferGeometry {
  const points = line.map(({ normal, point }, index) => {
    const along = new Vector3().subVectors(
      new Vector3(...line[Math.min(index + 1, line.length - 1)].point),
      new Vector3(...line[Math.max(index - 1, 0)].point),
    );
    const aside = new Vector3().crossVectors(along, normal).normalize();
    const isAcross = Math.abs(along.x) > Math.hypot(along.y, along.z);

    if (isAcross ? aside.y + aside.z < 0 : aside.x * (point[0] - MIDDLE) < 0) {
      aside.negate();
    }
    return new Vector3(...point)
      .addScaledVector(aside, 4.5)
      .addScaledVector(normal, 0.3)
      .toArray();
  });
  const normals = line.map(({ normal }) => normal);

  return createStitches(
    points,
    (at) => {
      const distances = points.map((point) =>
        at.distanceToSquared(new Vector3(...point)),
      );
      return normals[distances.indexOf(Math.min(...distances))].clone();
    },
    { gap: 1.7, length: 3.4, width: 0.9 },
  );
}

/** What is sewn on the edge of the floor mats. */
function printMats(labels: LabelSheet): void {
  for (const side of [-1, 1]) {
    labels.print(
      new Matrix4()
        .makeBasis(
          new Vector3(0, 0, side),
          new Vector3(side, 0, 0),
          new Vector3(0, 1, 0),
        )
        .setPosition(612 * side, 382.5, 380),
      [0, 0, 126, 12],
      (context) => {
        context.fillStyle = '#27457c';
        context.fillRect(-62, -3, 36, 6);
        context.fillRect(26, -3, 36, 6);
        context.fillStyle = '#b9bcc0';
        context.font = '600 11px Arial';
        context.fillText('Honda e', 0, 0.4);
      },
      0.6,
    );
  }
}
