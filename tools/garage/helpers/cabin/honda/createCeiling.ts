import { type BufferGeometry, MathUtils, Matrix4 } from 'three';

import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { type Probe } from '../bodies';
import { type LabelSheet } from '../LabelSheet';
import {
  createCurve,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createSurface,
  createSweep,
  type Spot,
  withTwins,
} from '../shapes';
import { CHROME, HEADLINER, OFF_WHITE } from './colors';
import { createPillars } from './createPillars';
import { createRoofConsole } from './createRoofConsole';
import { createVisors } from './createVisors';
import { interpolate } from './interpolate';
import { getPillarPoint, PILLAR } from './pillar';

/** In millimetres towards the nose: where the lining of the project stops being the one that shows. */
export const HEADER_START = 250;
/** Where the header ends under the windscreen, and the height of its glass. */
const GLASS: [x: number, nose: number, up: number][] = [
  [0, 373, 1410],
  [100, 372, 1409],
  [200, 369, 1406],
  [300, 361, 1403],
  [365, 354, 1400],
  [430, 346, 1395],
  [490, 334, 1389],
  [506, 331, 1387],
];
const HEADER_EDGE = 506;
/** Between the lining and the trim of the pillars, above the doors. */
const JOINT: [nose: number, x: number][] = [
  [250, 518.7],
  [225, 514.1],
  [200, 509.8],
  [150, 503.1],
  [100, 498.8],
  [0, 494.8],
  [-200, 491.9],
  [-500, 486.5],
  [-700, 481],
  [-900, 473.8],
  [-1100, 465.7],
];
const JOINT_COLOR = '#8a877f';
const UP: Point = [0, 1, 0];

/** What is above the driver, down to the glass and to the doors. */
export function createCeiling(lining: Probe, labels: LabelSheet): Part[] {
  return [
    createPart('headliner', HEADLINER, createHeader(lining)),
    createPart('hardPlastic', JOINT_COLOR, ...withTwins(createJoint(lining))),
    createPart('hardPlastic', OFF_WHITE, ...createHandles(lining)),
    ...createPillars(),
    ...createRoofConsole(labels),
    ...createRoofCover(lining),
    ...createVisors(labels),
  ];
}

/** Above each door. */
function createHandles(lining: Probe): BufferGeometry[] {
  const create = (nose: number) => {
    const x = 500;
    const [front, back] = [nose + 92, nose - 92].map(
      (at) => probeUp(lining, x, at)[1],
    );
    const drop = 32;
    const path = createCurve(
      [
        [x + 6, front + 3, nose + 92],
        [x + 2, front - 10, nose + 90],
        [x - 6, front - drop + 3, nose + 76],
        [x - 8, front - drop, nose + 56],
        [x - 8, back - drop, nose - 56],
        [x - 6, back - drop + 3, nose - 76],
        [x + 2, back - 10, nose - 90],
        [x + 6, back + 3, nose - 92],
      ],
      36,
    );
    return createSweep(
      path,
      [
        [-9, -3],
        [-7, -5],
        [7, -5],
        [9, -3],
        [9, 3],
        [7, 5],
        [-7, 5],
        [-9, 3],
      ],
      {
        getSize: (ratio) =>
          1 + 0.5 * Math.max(0, Math.abs(ratio - 0.5) - 0.36) * 7,
        up: [-0.5, -1, 0],
      },
    );
  };
  return withTwins(...[15, -590].map(create));
}

/** From the lining of the project to the glass, where it turns up. */
function createHeader(lining: Probe): BufferGeometry {
  const columns = 30;
  const sides = 8;
  const ribs = Array.from({ length: columns + sides + 1 }, (_, index) => {
    const isSide = index > columns;
    const ratio = isSide ? (index - columns) / sides : index / columns;
    const backX = isSide
      ? MathUtils.lerp(519, 556, ratio)
      : HEADER_EDGE * ratio;
    const start = probeUp(lining, backX, HEADER_START - 1);
    const slope = (start[1] - probeUp(lining, backX, HEADER_START - 9)[1]) / 8;
    const [x, top, front] = isSide
      ? getPillarPoint(PILLAR.length - 1, ratio)
      : getGlass(HEADER_EDGE * ratio);
    const edge = isSide ? 2 : 13;
    const low = isSide ? top : top - edge;

    return [
      ...Array.from({ length: 12 }, (_unused, step): Point => {
        const along = step / 11;
        const length = front - edge - start[2];
        const [b, c, d] = [
          3 * along ** 2 - 2 * along ** 3,
          along ** 3 - 2 * along ** 2 + along,
          along ** 3 - along ** 2,
        ];
        return [
          MathUtils.lerp(backX, x, b),
          start[1] + (low - start[1]) * b + length * (slope * c - 0.26 * d),
          start[2] + length * along,
        ];
      }),
      ...[0.35, 0.7, 1].map((part): Point => {
        const angle = (part * Math.PI) / 2;
        return [
          x,
          low + edge * (1 - Math.cos(angle)),
          front - edge + edge * Math.sin(angle),
        ];
      }),
    ];
  });

  return createSurface([
    ...ribs
      .slice(1)
      .toReversed()
      .map((rib) => rib.map(([x, up, nose]): Point => [-x, up, nose])),
    ...ribs,
  ]);
}

function createJoint(lining: Probe): BufferGeometry {
  const path = createCurve(
    JOINT.map(([nose, x]): Point => [x, 0, nose]),
    60,
  ).map(([x, , nose]): Point => {
    const [, up] = probeUp(lining, x - 1, nose);
    return [x, up - 0.2, nose];
  });
  return createSweep(path, createRectangle(3, 1.4), { up: UP });
}

/** The cloth that hides the glass roof, closed, and the lamps behind it. */
function createRoofCover(lining: Probe): Part[] {
  const follow = (spots: Spot[], low: number) =>
    spots.map(([x, nose]): Point => {
      const [, up] = probeUp(lining, x, nose);
      return [x, up - low, nose];
    });
  const outline = createOutline(
    [
      [-375, -600],
      [375, -600],
      [375, 60],
      [-375, 60],
    ],
    40,
  )
    .getSpacedPoints(220)
    .map(({ x, y }): Spot => [x, y]);
  const groove = createSweep(
    follow(outline.slice(0, -1), 0.3),
    createRectangle(3, 0.6),
    { isClosed: true, up: UP },
  );
  const grip = createSurface(
    [30, 24, 18, 12].map((nose, row) =>
      Array.from({ length: 10 }, (_, column): Point => {
        const ratio = column / 9;
        const [x] = [MathUtils.lerp(-45, 45, ratio)];
        const isEdge = column === 0 || column === 9;
        return [
          x,
          probeUp(lining, x, nose)[1] - (isEdge ? 0.2 : [0.2, 4, 7, 0.2][row]),
          nose,
        ];
      }),
    ),
  );
  const lamps = [-190, -65, 65, 190].map((x) => {
    const [, up, nose] = probeUp(lining, x, -860);
    return new Matrix4()
      .makeTranslation(x, up + 1.5, nose)
      .multiply(new Matrix4().makeRotationX(Math.PI / 2));
  });
  const disc = (radius: number, depth: number, at: Matrix4) =>
    createPlate(
      createOutline(createRectangle(2 * radius, 2 * radius), radius),
      depth,
      1,
      6,
    ).applyMatrix4(at);

  return [
    createPart('hardPlastic', JOINT_COLOR, groove),
    createPart('headliner', HEADLINER, grip),
    createPart('chrome', CHROME, ...lamps.map((at) => disc(12, 3.5, at))),
    createPart(
      'hardPlastic',
      '#f1f1ee',
      ...lamps.map((at) => disc(9.5, 4.5, at)),
    ),
  ];
}

/** Where the header stops under the glass. */
function getGlass(x: number): Point {
  const [nose, up] = ([1, 2] as const).map((axis) =>
    interpolate(
      GLASS.map((row): Spot => [row[0], row[axis]]),
      x,
    ),
  );
  return [x, up, nose];
}

/** There is a thin slit in it, along the doors. */
function probeUp(lining: Probe, x: number, nose: number): Point {
  return (lining([x, 1150, nose], UP) ?? lining([x - 3, 1150, nose], UP))!
    .point;
}
