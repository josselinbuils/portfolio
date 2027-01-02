import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three';

import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { type Probe } from '../bodies';
import { type LabelSheet } from '../LabelSheet';
import {
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createStitches,
  createSurface,
  lift,
  type Spot,
  withTwins,
} from '../shapes';
import { BLACK, CHARCOAL, PIANO } from './colors';

const CLOTH = '#a8abb1';
const SEAM = '#b06c3c';
/** In millimetres: the height of the trim of the doors, under the glass. */
export const DOOR_TOP = 1012;
const GRID = { height: 62, width: 116, x: 57 };
const HANDLE = { height: 64, width: 132, x: -69 };
const ARMREST = { back: -235, front: 460 };
/** Of the hollow of the panel of the switches, along the door. */
const PULL = { back: 102, front: 224 };

/** What one sees and touches of the two front doors. */
export function createDoors(trim: Probe, labels: LabelSheet): Part[] {
  const place = getPlace(1);
  const put = (shape: BufferGeometry, x = 0, y = 0, z = 0) =>
    shape.translate(x, y, z).applyMatrix4(place);
  const openings = [GRID, HANDLE].map(({ height, width, x }) =>
    createRectangle(width, height, [x, 0]),
  );
  const frame = put(
    createPlate(
      createOutline(
        createRectangle(408, 126),
        25,
        openings.map((opening) => createHole(opening, 16)),
      ),
      19,
      8,
      8,
      4,
    ),
    0,
    0,
    -6,
  );
  const grid = put(
    createPlate(createOutline(openings[0], 16), 4, 0.5),
    0,
    0,
    0,
  );
  const well = put(createWell());
  const pull = put(
    createSurface(
      Array.from({ length: 21 }, (_, index) => {
        const ratio = index / 20;
        const bow = Math.sin(Math.PI * ratio);
        const center: Point = [
          HANDLE.x + 58 - 112 * ratio,
          -4 - 12 * bow,
          -3 + 12 * bow,
        ];
        return Array.from({ length: 12 }, (_unused, side): Point => {
          const angle = (side / 12) * 2 * Math.PI;
          return [
            center[0],
            center[1] + (9 + 3 * bow) * Math.cos(angle),
            center[2] + 4.5 * Math.sin(angle),
          ];
        });
      }),
      { isTube: true },
    ),
  );
  const tab = put(
    createPlate(createOutline(createRectangle(20, 34), 6), 10, 3, 5, 3),
    HANDLE.x - 47,
    9,
    -8,
  );
  const seams = [0, 1].map((half) =>
    createStitches(
      Array.from({ length: 90 }, (_, index): Point => {
        const nose = 190 - 4 * half - 5.1 * index;
        const { normal, point } = trim([600, 846, nose], [1, 0, 0])!;
        return new Vector3(...point).addScaledVector(normal, 0.4).toArray();
      }),
      () => new Vector3(-0.9, 0.42, 0),
      {
        gap: 2.4,
        length: 5.6,
        slant: half ? 0.7 : -0.7,
        width: 1.3,
      },
    ),
  );
  for (const side of [1, -1]) {
    labels.print(
      lift(getPlace(side), 4),
      [side * GRID.x, 0, GRID.width - 8, GRID.height - 8],
      drawGrid,
      0.7,
    );
  }
  printSwitches(labels);

  return [
    createPart('softPlastic', CHARCOAL, ...withTwins(frame)),
    createPart(
      'hardPlastic',
      BLACK,
      ...withTwins(grid, well, tab, ...createRearPanels()),
    ),
    createPart('gloss', PIANO, ...withTwins(pull)),
    createPart('stitch', SEAM, ...withTwins(...seams)),
    createPart('fabric', CLOTH, ...withTwins(createArmrest())),
    createPart('rubber', BLACK, ...withTwins(createLip())),
  ];
}

/** Under the switches, with round ends. */
function createArmrest(): BufferGeometry {
  const { back, front } = ARMREST;
  const section: Spot[] = [
    [774, 738],
    [768, 738.5],
    [722, 738.5],
    [714, 736],
    [708, 730],
    [705.5, 721],
    [705, 700],
    [705, 680],
    [706.5, 662],
    [711, 645],
    [720, 628],
    [734, 612],
    [752, 602],
    [774, 597],
  ];
  const ends = [0, 1.2, 4, 9, 16, 25, 36];
  const noses = [
    ...ends.map((shift) => front - shift),
    300,
    PULL.front + 1,
    PULL.front,
    PULL.back,
    PULL.back - 1,
    0,
    -120,
    ...ends.toReversed().map((shift) => back + shift),
  ];
  return createSurface(
    noses.map((nose) => {
      const shift = Math.min(front - nose, nose - back, 36) / 36;
      const size = Math.sqrt(1 - (1 - shift) ** 2);
      const isInPull = nose >= PULL.back && nose <= PULL.front;

      return section.map(([x, up]): Point => [
        MathUtils.lerp(774, x, 0.35 + 0.65 * size),
        isInPull && x >= 722
          ? 730
          : MathUtils.lerp(690, up, 0.55 + 0.45 * size),
        nose,
      ]);
    }),
  );
}

/** From the trim to the glass, all along it. */
function createLip(): BufferGeometry {
  const section: Spot[] = [
    [707, -1],
    [712, -4],
    [718, -4],
    [721, 1],
    [726, 6.5],
    [732, 9.5],
    [741, 11.5],
    [752, 9],
    [758, -8],
  ];
  return createSurface(
    Array.from({ length: 26 }, (_, index) => {
      const nose = MathUtils.lerp(735, -306, index / 25);
      const up = DOOR_TOP + 4 * MathUtils.smoothstep(-nose, -250, 300);

      return section.map(([x, high]): Point => [x, up + high, nose]);
    }),
  );
}

/** Behind the corner of the rear windows, and under them: the day would come through. */
function createRearPanels(): BufferGeometry[] {
  return [
    createSurface(
      [-1040, -1200].map((nose): Point[] => [
        [754, 1020, nose],
        [656, 1290, nose],
      ]),
    ),
    createSurface(
      [-440, -1200].map((nose): Point[] => [
        [772, 985, nose],
        [756, 1047, nose],
      ]),
    ),
  ];
}

/** Behind the pull of the door. */
function createWell(): BufferGeometry {
  const { height, width, x } = HANDLE;

  return createSurface(
    Array.from({ length: 19 }, (_, row) =>
      Array.from({ length: 11 }, (_unused, column): Point => {
        const [along, across] = [row / 9 - 1, column / 5 - 1];
        const depth = (1 - along ** 4) * (1 - across ** 4);
        return [
          x + (along * (width + 6)) / 2,
          (across * (height + 6)) / 2,
          3 - 30 * depth,
        ];
      }),
    ),
  );
}

function drawGrid(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#060607';

  for (let row = -10; row <= 10; row++) {
    for (let column = -21; column <= 21; column++) {
      context.beginPath();
      context.arc(
        (column + (row % 2) / 2) * 2.55,
        row * 2.5,
        0.75,
        0,
        2 * Math.PI,
      );
      context.fill();
    }
  }
}

/** The one of the frame of a door, by its side: along the door, up along its slope, and to the driver. */
function getPlace(side: number): Matrix4 {
  const up = new Vector3(-51 * side, 140, 0).normalize();
  const along = new Vector3(0, 0, side);

  return new Matrix4()
    .makeBasis(along, up, new Vector3().crossVectors(along, up))
    .setPosition(736 * side, 857, 403);
}

/** On the door of the driver, seen from above. */
function printSwitches(labels: LabelSheet): void {
  const place = new Matrix4()
    .makeBasis(
      new Vector3(-1, 0, 0),
      new Vector3(0, 0, 1),
      new Vector3(0, 1, 0),
    )
    .setPosition(737, 748.2, 0);
  const print = (
    at: [x: number, nose: number],
    draw: (context: CanvasRenderingContext2D) => void,
  ) => labels.print(place, [...at, 20, 24], draw);

  for (const nose of [274, 328]) {
    for (const x of [-9, 9]) {
      print([x, nose], (context) => context.fillRect(-3.5, -0.5, 7, 1));
    }
  }
  print([-1, 412], (context) => {
    context.lineWidth = 0.8;
    context.strokeRect(-4, -2.6, 8, 5.2);
    context.beginPath();
    context.moveTo(-1.6, 1);
    context.lineTo(1.6, -1);
    context.stroke();

    for (const [x, y] of [
      [0, -8],
      [0, 8],
      [-8, 0],
      [8, 0],
    ]) {
      context.beginPath();
      context.arc(x, y, 0.6, 0, 2 * Math.PI);
      context.fill();
    }
  });
}
