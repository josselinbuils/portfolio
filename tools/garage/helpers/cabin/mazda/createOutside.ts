import { type BufferGeometry, MathUtils, Vector3 } from 'three';

import { type Part } from '../../createParts';
import { type NamedBody } from '../../createRaceNodes';
import { type Point } from '../../rider/fields';
import { cutBody } from '../bodies';
import {
  createCurve,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  createSection,
  createSurface,
  createSweep,
  createTube,
  createTwin,
  getPlacement,
} from '../shapes';
import { COLORS } from './colors';
import { getGlassFoot } from './createDashboard';

/** From the middle of the left mirror, every 15 degrees from its outer end. */
const MIRROR = {
  at: [862, 861],
  glass: [
    67.8, 64.4, 57.8, 51.9, 48.6, 47.3, 48.9, 55.5, 66.7, 76, 77.3, 72.2, 68.9,
    72.2, 77.7, 76.6, 67, 56, 51.1, 52.6, 56.1, 59, 62.2, 66.2,
  ],
  shell: [
    89.8, 85, 76, 68.4, 64.2, 62.4, 63.4, 70.2, 82.3, 92.4, 93.3, 86.8, 82.6,
    86.5, 92.7, 91.5, 80.8, 69, 64.1, 66.5, 71.1, 75.6, 81.3, 87.5,
  ],
};
/** Where each wiper turns, and the ends of its blade, to the left. */
const WIPERS = [
  { axle: 120, blade: [60, 610] },
  { axle: -430, blade: [-490, -40] },
];

/** What is seen through the glass: the wipers and the mirrors. */
export function createOutside(): Part[] {
  const mirror = createMirrorFrame();
  const wipers = WIPERS.map(createWiper);

  return [
    createPart(
      'hardPlastic',
      COLORS.hard,
      createCowl(),
      mirror,
      createTwin(mirror),
      ...wipers.flatMap(({ arm }) => arm),
    ),
    createPart(
      'rubber',
      COLORS.rubber,
      ...wipers.map(({ blade }) => blade),
      createTube(
        createSpan((left) => [
          left,
          getBonnet(left)[1] - 5,
          getBonnet(left)[0] - 5,
        ]),
        5,
      ),
    ),
  ];
}

/** Makes room for the cowl, the doors, and the frames of the mirrors. */
export function prepare(bodies: NamedBody[]): NamedBody[] {
  return bodies.map((body) => {
    switch (body.name) {
      case 'Body':
        return cutBody(body, (left, up, forward) => {
          const cowl = Math.max(
            800 - up,
            Math.abs(left) - 730,
            forward - getBonnet(left)[0],
            getGlassFoot(left) - 50 - forward,
          );
          // Behind the panels of the doors
          const door = Math.max(
            Math.abs(Math.abs(left) - 690) - 3,
            -760 - forward,
          );
          // In front of the trims right behind them
          const side = Math.max(
            Math.abs(Math.abs(left) - 670) - 34,
            Math.abs(up - 770) - 78,
            Math.abs(forward + 836) - 90,
          );
          return Math.min(cowl, door, side);
        });

      case 'Bulkhead latch':
      case 'Side cup ring':
        return { ...body, look: { ...body.look, color: COLORS.key } };

      case 'Mirror left':
      case 'Mirror right':
        return cutBody(
          body,
          (left, _, forward) =>
            forward - 26 + 0.36 * (Math.abs(left) - MIRROR.at[0] + 78),
        );

      case 'Rear window':
        return { ...body, look: { ...body.look, color: '#c3c8c5' } };

      default:
        return body;
    }
  });
}

/** Between the glass and the bonnet, with thin slots all along. */
function createCowl(): BufferGeometry {
  const count = 44;

  return createSurface(
    createSpan((left) => [left, 0, 0]).map(([left]) => {
      const start = getGlassFoot(left) - 40;
      const [end, height] = getBonnet(left);

      return Array.from({ length: count + 1 }, (_, index): Point => {
        const ratio = index / count;
        const slot = ratio > 0.3 && ratio < 0.9 ? 2.5 * (index % 2) : 0;
        return [
          left,
          MathUtils.lerp(803, height - 11, ratio) - slot,
          MathUtils.lerp(start, end + 12, ratio),
        ];
      });
    }),
  );
}

/** Black, wide, and deeper than the glass. */
function createMirrorFrame(): BufferGeometry {
  const { at, glass, shell } = MIRROR;
  const rings: [
    radii: number[],
    grow: number,
    [start: number, slope: number],
  ][] = [
    [glass, -8, [14, 0.356]],
    [glass, 0.5, [-2, 0.356]],
    [glass, 2.5, [-4.5, 0.38]],
    [shell, -7, [-1, 0.42]],
    [shell, -1, [1, 0.42]],
    [shell, 1.5, [5, 0.42]],
    [shell, 1.5, [22, 0.42]],
  ];
  const rows = rings.map(([radii, grow, [start, slope]]) =>
    createCurve(
      radii.map((radius, index): Point => {
        const angle = (index * Math.PI) / 12;
        const left = at[0] + (radius + grow) * Math.cos(angle);
        return [
          left,
          at[1] + (radius + grow) * Math.sin(angle),
          start - slope * (left - 792),
        ];
      }),
      72,
      true,
    ),
  );
  return createSurface(rows, { isTube: true });
}

function createSpan(getPoint: (left: number) => Point): Point[] {
  return Array.from({ length: 31 }, (_, index) =>
    getPoint(725 - (1450 / 30) * index),
  );
}

function createWiper({ axle, blade: [inner, outer] }: (typeof WIPERS)[number]) {
  const middle = (inner + outer) / 2;
  const blade = createSweep(
    Array.from({ length: 15 }, (_, index) =>
      getBladePoint(MathUtils.lerp(inner, outer, index / 14)),
    ),
    [
      [-5, 2],
      [-3, 6],
      [3, 6],
      [5, 2],
      [1.2, 0],
      [0.6, -7],
      [-0.6, -7],
      [-1.2, 0],
    ],
    { up: [0, 0.87, 0.5] },
  );
  const axlePoint: Point = [axle, 845, getGlassFoot(axle) + 74];
  const above = ([left, up, forward]: Point): Point => [
    left,
    up + 11,
    forward + 4,
  ];
  const arm = createSweep(
    createCurve(
      [
        axlePoint,
        above(getBladePoint(axle + 130)),
        above(getBladePoint(middle)),
      ],
      18,
    ),
    createSection(createOutline(createRectangle(14, 5), 1.5), 2),
    { getSize: (ratio) => 1.15 - 0.5 * ratio, up: [0, 0.87, 0.5] },
  );
  const cap = createRing(
    [
      [13, -22],
      [13, 3],
      [11, 6],
      [0, 7],
    ],
    32,
  ).applyMatrix4(
    getPlacement(
      new Vector3(...axlePoint),
      new Vector3(0, 1, 0.05),
      new Vector3(0, 0, 1),
    ),
  );
  const hinge = createPlate(createOutline(createRectangle(34, 12), 3), 12, 2)
    .translate(0, 0, 2)
    .applyMatrix4(
      getPlacement(
        new Vector3(...getBladePoint(middle)),
        new Vector3(0, 0.87, 0.5),
        new Vector3(0, 0.5, -0.87),
      ),
    );

  return { arm: [arm, cap, hinge], blade };
}

/** On the glass, a bit above its foot. */
function getBladePoint(left: number): Point {
  return [left, 855 - 11 * (left / 600) ** 2, getGlassFoot(left) - 22];
}

/** Its rear edge: to the nose, and up. */
function getBonnet(left: number): [forward: number, up: number] {
  const side = Math.abs(left) / 680;
  return [614 - 208 * side ** 2.9, 851 - 29 * side ** 2.1];
}
