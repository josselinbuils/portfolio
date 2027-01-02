import { Box3, type BufferGeometry, MathUtils, Vector3 } from 'three';

import { type Part } from '../../createParts';
import { intersect, type Point } from '../../rider/fields';
import { type LabelSheet } from '../LabelSheet';
import {
  createCurve,
  createHole,
  createOutline,
  createPart,
  createPlate,
  createProfile,
  createRectangle,
  createRing,
  createSection,
  createSolid,
  createStitches,
  createSurface,
  createSweep,
  createTwin,
  getPlacement,
  lift,
  type Spot,
  withTwins,
} from '../shapes';
import { COLORS } from './colors';
import { drawDots, drawSymbol, SYMBOLS } from './symbols';

/** To the front and up from the middle of the handle, whose tip is in front. */
const CUP: Spot[] = [
  [74, 32],
  [40, 28],
  [5, 22.5],
  [-30, 17],
  [-58, 11.5],
  [-69, -7],
  [-72, -31.5],
  [-32, -32.5],
  [5, -28.5],
  [26, -17],
  [41.5, -1.5],
  [57, 18],
];
const CUP_RADII = [2, 30, 30, 30, 9, 9, 5, 20, 20, 20, 20, 20];
const CUP_DEPTH = 20;
/** Of the painted panel, when its top is the lowest. */
const PANEL = { bottom: 704, front: 16, rear: -732, top: 819 };
/** How the painted panel leans. */
const FACE = new Vector3(-0.93, 0.37, 0).normalize();
const HANDLE = getPlacement(new Vector3(667.5, 762, -108), FACE);

/** What their inner side is made of: painted at the top, as the outside. */
export function createDoors(labels: LabelSheet): Part[] {
  const handle = createHandle();
  const armrest = getPlacement(
    new Vector3(634, 620.5, -176),
    new Vector3(-0.61, 0.79, 0),
    new Vector3(0.79, 0.61, 0),
  );
  const keys = [-24, 14].map((along) =>
    createPlate(createOutline(createRectangle(27, 25, [along, 0]), 4), 7, 1.6)
      .translate(0, 0, 0.5)
      .applyMatrix4(armrest),
  );
  const knob = createRing(
    [
      [15, 0],
      [15, 2],
      [14, 3],
      [8, 3.4],
      [7, 4],
      [7, 12],
      [6, 13.4],
      [0, 13.6],
    ],
    36,
  )
    .translate(64, 0, 2)
    .applyMatrix4(armrest);

  for (const along of [-24, 14]) {
    labels.print(lift(armrest, 7.6), [along, 6, 9, 9], (context) =>
      drawSymbol(context, SYMBOLS.window, 0, 0, 8),
    );
  }

  return [
    createPart('seenPaint', COLORS.paint, ...withTwins(createPanel())),
    createPart(
      'hardPlastic',
      COLORS.key,
      createPlate(
        createOutline(
          [
            [-112, -24],
            [60, -24],
            [112, 2],
            [70, 24],
            [-112, 24],
          ],
          [14, 60, 8, 60, 14],
        ),
        3,
      ).applyMatrix4(armrest),
    ),
    createPart(
      'hardPlastic',
      COLORS.key,
      ...withTwins(...handle.dark),
      ...keys,
      createTwin(keys[1]),
      knob,
      ...withTwins(createSpeaker(labels)),
    ),
    createPart('chrome', COLORS.chrome, ...withTwins(handle.bright)),
    createPart('rubber', '#a3121b', ...withTwins(handle.mark)),
    createPart('leather', COLORS.leather, ...withTwins(createInsert())),
    createPart('stitch', COLORS.thread, ...withTwins(...createSeams())),
  ];
}

function createHandle() {
  const grow = ([along, up]: Spot): Spot => [along * 1.07, up * 1.12];
  const walls = createPlate(
    createOutline(CUP.map(grow), CUP_RADII, [createHole(CUP, CUP_RADII)]),
    CUP_DEPTH,
    0.4,
  ).translate(0, 0, -CUP_DEPTH - 5);
  const bottom = createPlate(createOutline(CUP.map(grow), CUP_RADII), 2);
  const lever = createSweep(
    createCurve(
      [
        [69, 28, -5],
        [54, 13, -4],
        [40, -3, -3],
        [25, -18, -3],
        [6, -26.5, -3],
        [-16, -28, -3],
        [-34, -26.5, -2],
        [-52, -25, -1],
        [-66, -25, -2],
      ],
      44,
    ),
    createSection(createOutline(createRectangle(9, 5), 2), 3),
    {
      // It ends with a pad
      getSize: (ratio) =>
        0.35 +
        0.65 * MathUtils.smoothstep(ratio, 0, 0.18) +
        0.75 * MathUtils.smoothstep(ratio, 0.62, 0.8),
      up: [0, 0, 1],
    },
  );
  const lock = createPlate(
    createOutline(createRectangle(30, 15, [-47, -5]), 4),
    12,
    2,
  ).translate(0, 0, -CUP_DEPTH);
  const mark = createPlate(
    createOutline(createRectangle(4, 19, [-29, -3]), 1),
    12.5,
  ).translate(0, 0, -CUP_DEPTH);

  return {
    bright: lever.applyMatrix4(HANDLE),
    dark: [walls, bottom.translate(0, 0, -CUP_DEPTH - 3), lock].map((shape) =>
      shape.applyMatrix4(HANDLE),
    ),
    mark: mark.applyMatrix4(HANDLE),
  };
}

/** The leather under the paint. */
function createInsert(): BufferGeometry {
  return createSurface(
    [PANEL.rear, -28].map((forward) =>
      [
        [664, 707],
        [657, 705],
        [653.5, 701],
        [652.6, 694],
        [652.4, 680],
        [653.4, 664],
        [656, 652],
        [660, 645],
        [664, 642],
      ].map(([left, up]): Point => [left, up, forward]),
    ),
  );
}

/** Painted, with a hole for the handle. */
function createPanel(): BufferGeometry {
  const EDGE = 6;
  const profile = createProfile([
    [742, 812],
    [722, 815],
    [697, 814],
    [691.5, 808],
    [674, 770],
    [661, 738],
    [657, 712],
    [668, 710],
    [742, 790],
  ]);
  const cup = createProfile(createSection(createOutline(CUP, CUP_RADII), 6));
  const toHandle = HANDLE.clone().invert();
  const place = new Vector3();

  return createSolid(
    (left, up, forward) => {
      const share = MathUtils.clamp((up - 704) / 115, 0, 1);
      const panel = intersect(
        profile(left, up - share * getRise(forward)) - EDGE,
        Math.max(PANEL.rear - forward, forward - PANEL.front),
        3,
      );
      place.set(left, up, forward).applyMatrix4(toHandle);

      return intersect(panel, 1.5 - cup(place.x, place.y), 5);
    },
    new Box3(
      new Vector3(648, 698, PANEL.rear - 6),
      new Vector3(748, 840, PANEL.front + 6),
    ),
    { cell: 2.5, error: 0.1 },
  );
}

function createSeams(): BufferGeometry[] {
  return [690, 679].map((up) =>
    createStitches(
      [PANEL.rear + 30, -350, -30].map((forward): Point => [
        652.3,
        up,
        forward,
      ]),
      () => new Vector3(-1, 0, 0),
    ),
  );
}

function createSpeaker(labels: LabelSheet): BufferGeometry {
  const place = getPlacement(
    new Vector3(660, 452, -77),
    new Vector3(-1, 0.05, 0),
  );
  for (const side of [1, -1]) {
    labels.print(
      getPlacement(
        new Vector3(side * 655.3, 452.3, -77),
        new Vector3(-side, 0.05, 0),
      ),
      [0, 0, 148, 148],
      (context) => drawDots(context, 72, 3.2, '#050505'),
      0.35,
    );
  }
  return createRing(
    [
      [82, -4],
      [82, 2],
      [80, 4.5],
      [77, 5.5],
      [75, 4.6],
      [0, 4.6],
    ],
    64,
  ).applyMatrix4(place);
}

/** The top is higher at the rear. */
function getRise(forward: number): number {
  return 14 * MathUtils.clamp((-forward - 300) / 400, 0, 1) ** 2;
}
