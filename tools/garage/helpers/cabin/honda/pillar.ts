import { MathUtils } from 'three';

import { type Point } from '../../rider/fields';
import { type Spot } from '../shapes';

/** The edges of a windscreen pillar and of what is above the door: to the glass, to the door, and along its window. */
export const PILLAR: [nose: number, glass: Spot, door: Spot, window: Spot][] = [
  [800, [624, 1082], [712, 975], [738, 975]],
  [760, [615, 1114], [703, 1010], [728, 1008]],
  [720, [606, 1142], [692, 1045], [717, 1034]],
  [680, [597, 1171], [680, 1080], [706, 1072]],
  [640, [588, 1199], [666, 1117], [693, 1106]],
  [600, [578, 1226], [652, 1151], [683, 1139]],
  [550, [566, 1258], [636, 1191], [670, 1183]],
  [500, [554, 1290], [621, 1229], [653, 1221]],
  [450, [540, 1322], [606, 1265], [640, 1255]],
  [400, [526, 1351], [590, 1300], [628, 1289]],
  [360, [514, 1374], [577, 1325], [617, 1314]],
  [331, [506, 1387], [569, 1341], [611, 1331]],
];

/** On the cover of a pillar: along it, by the rows of `PILLAR`, and from the glass to the door. */
export function getPillarPoint(row: number, ratio: number): Point {
  const before = MathUtils.clamp(Math.floor(row), 0, PILLAR.length - 2);
  const at = row - before;
  const mix = (edge: 1 | 2, axis: 0 | 1) =>
    smooth(
      [-1, 0, 1, 2].map(
        (step) =>
          PILLAR[MathUtils.clamp(before + step, 0, PILLAR.length - 1)][edge][
            axis
          ],
      ),
      at,
    );
  const nose = smooth(
    [-1, 0, 1, 2].map(
      (step) => PILLAR[MathUtils.clamp(before + step, 0, PILLAR.length - 1)][0],
    ),
    at,
  );
  const [fromX, fromUp, toX, toUp] = [
    mix(1, 0),
    mix(1, 1),
    mix(2, 0),
    mix(2, 1),
  ];
  const [wide, high] = [toX - fromX, toUp - fromUp];
  const length = Math.hypot(wide, high);
  const bulge = length * 0.2 * (1 - Math.abs(2 * ratio - 1) ** 2.6) ** 0.5;

  return [
    fromX + wide * ratio + (bulge * high) / length,
    fromUp + high * ratio - (bulge * wide) / length,
    nose,
  ];
}

/** Between the second and the third value of four (Catmull-Rom). */
function smooth([a, b, c, d]: number[], ratio: number): number {
  return (
    b +
    0.5 *
      ratio *
      (c -
        a +
        ratio * (2 * a - 5 * b + 4 * c - d + ratio * (3 * (b - c) + d - a)))
  );
}
