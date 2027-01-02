import { type BufferGeometry, MathUtils } from 'three';

import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { type Probe } from '../bodies';
import { type LabelSheet } from '../LabelSheet';
import {
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  createSurface,
  createSweep,
  getFacing,
  type Spot,
} from '../shapes';
import { BLACK, PIANO, WOOD } from './colors';
import { createHeating } from './createHeating';
import { createShelfButtons } from './createShelfButtons';
import { createSockets } from './createSockets';
import { createVents } from './createVents';

/** The shelf and what is under it, but for the wheel. */
export function createDashboard(
  lower: Probe,
  top: Probe,
  labels: LabelSheet,
): Part[] {
  return [
    ...createVents(labels),
    ...createHeating(labels),
    ...createShelfButtons(labels),
    ...createSockets(labels),
    ...createGloveBox(lower),
    createPart('carpet', '#1d1c1e', createHood()),
    createPart('gloss', PIANO, createSunSensor(top)),
    ...createConsole(),
  ];
}

/** The edge of the wood, where the project has a slit, and what parts the tray. */
function createConsole(): Part[] {
  const edge: [nose: number, x: number][] = [
    [-38, 81.5],
    [-60, 82.9],
    [-80, 83.8],
    [-100, 84.4],
    [-120, 84.2],
    [-144, 83],
  ];
  return [
    createPart(
      'woodLong',
      WOOD,
      createSurface(
        edge.map(([nose, x]): Point[] => [
          [x - 5, 640, nose],
          [x - 3.6, 639.9, nose],
          [x - 1.6, 639, nose],
          [x - 0.5, 637.4, nose],
          [x, 635.5, nose],
        ]),
      ),
    ),
    ...(
      [
        [BLACK, 430, 568, 9],
        ['#85888c', 567, 573, 4],
      ] as const
    ).map(([color, from, to, depth], index) =>
      createPart(
        index ? 'silver' : 'hardPlastic',
        color,
        createPlate(
          createOutline(createRectangle(137, to - from), 2),
          depth,
          1.5,
        ).applyMatrix4(getFacing([0, (from + to) / 2, -256 + depth / 2])),
      ),
    ),
  ];
}

/** A lid in the passenger's side of the dashboard. */
function createGloveBox(lower: Probe): Part[] {
  const project = ([x, up]: Spot): Point => {
    const [, , nose] = lower([x, up, 300], [0, 0, 1])!.point;
    return [x, up, nose - 0.2];
  };
  const joint = createOutline(
    createRectangle(352, 102, [-424, 736]),
    12,
  ).getSpacedPoints(120);

  return [
    createPart(
      'hardPlastic',
      '#0c0d0e',
      createSweep(
        joint.slice(0, -1).map(({ x, y }) => project([x, y])),
        createRectangle(0.8, 2.6),
        { isClosed: true, up: [0, 0, -1] },
      ),
    ),
  ];
}

/** Of the steering column: it goes up in front of the glass. */
function createHood(): BufferGeometry {
  const rows: [nose: number, high: number, low: number, side: number][] = [
    [546, 926, 890, 120],
    [541, 926.5, 890, 120],
    [530, 924.5, 890, 120],
    [500, 918, 884, 119],
    [470, 908, 870, 117],
    [445, 894, 845, 114],
    [425, 876, 815, 110],
    [412, 850, 800, 106],
  ];
  return createSurface(
    rows.map(([nose, high, low, side]) =>
      [1, 0.99, 0.96, 0.92, 0.87, 0.82, 0.76, 0.4]
        .flatMap((ratio) => [-ratio, ratio])
        .toSorted((a, b) => a - b)
        .map((ratio): Point => [
          318.5 + ratio * side,
          MathUtils.lerp(
            high,
            low,
            MathUtils.smoothstep(Math.abs(ratio), 0.78, 0.98),
          ),
          nose,
        ]),
    ),
  );
}

/** In the middle of the dashboard, near the glass. */
function createSunSensor(top: Probe): BufferGeometry {
  const nose = 850;
  const up = top([0, 1200, nose], [0, -1, 0])!.point[1];

  return createRing(
    [
      [0.01, 6],
      [4, 5.4],
      [7.5, 3.6],
      [10, 0.5],
      [11.5, 0.3],
      [12, -1],
    ],
    32,
  )
    .rotateX(-Math.PI / 2)
    .translate(0, up, nose);
}
