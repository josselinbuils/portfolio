import { type BufferGeometry, Vector3 } from 'three';

import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import {
  createCurve,
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createSurface,
  createSweep,
  type Spot,
  withTwins,
} from '../shapes';
import { BLACK, OFF_WHITE } from './colors';
import { getPillarPoint, PILLAR } from './pillar';

const PILLAR_ROWS = 44;
/** The same edges, where the header and the lining of the project are. */
const DOOR_TOP: [nose: number, door: Spot, window: Spot][] = [
  [290, [562, 1357], [606, 1350]],
  [250, [557, 1371], [601, 1367]],
  [200, [556, 1386], [596, 1382]],
  [100, [551, 1407], [588, 1402]],
  [0, [543, 1419], [584, 1412]],
  [-100, [536, 1427], [580, 1420]],
  [-200, [530, 1432], [577, 1424]],
  [-310, [524, 1435], [576, 1425]],
];

/** What is around the windows of the front doors, but for the doors. */
export function createPillars(): Part[] {
  const pillar = createPillar();
  const seal = createDoorSeal();

  return [
    createPart('hardPlastic', OFF_WHITE, ...withTwins(...pillar.cover)),
    createPart('hardPlastic', BLACK, ...withTwins(pillar.recess, seal.frame)),
    createPart('rubber', BLACK, ...withTwins(seal.lip)),
  ];
}

/** What the door closes on, then the frame of its window. */
function createDoorSeal(): { frame: BufferGeometry; lip: BufferGeometry } {
  const edges = [
    ...PILLAR.map(([nose, , door, window]): [number, Spot, Spot] => [
      nose,
      door,
      window,
    ]),
    ...DOOR_TOP,
  ];
  const inner = createCurve(
    edges.map(([nose, door]): Point => [...door, nose]),
    90,
  );
  const outer = createCurve(
    edges.map(([nose, , window]): Point => [...window, nose]),
    900,
  );
  const draw = (
    section: [across: number, out: number][],
    isFromGlass = false,
  ) =>
    createSurface(
      inner.map((from, index) => {
        const to = getNearest(outer, from);
        const across = new Vector3().subVectors(
          new Vector3(...to),
          new Vector3(...from),
        );
        const width = across.length();
        const along = new Vector3().subVectors(
          new Vector3(...inner[Math.min(index + 1, inner.length - 1)]),
          new Vector3(...inner[Math.max(index - 1, 0)]),
        );
        across.normalize();
        const out = new Vector3().crossVectors(across, along).normalize();

        if (out.x > 0) {
          out.negate();
        }
        return section.map(([far, high]) =>
          new Vector3(...from)
            .addScaledVector(across, isFromGlass ? width + far : far)
            .addScaledVector(out, high)
            .toArray(),
        );
      }),
    );

  return {
    frame: draw(
      [
        [-22, 2],
        [-3, 4],
        [-1, 3],
        [0, 1],
        [1, -14],
      ],
      true,
    ),
    lip: draw([
      [-5, -2],
      [-4, 4],
      [-1, 8],
      [4, 10.5],
      [9, 10],
      [13, 7],
      [15, 2],
    ]),
  };
}

/** The cover of a windscreen pillar, with its demister. */
function createPillar(): { cover: BufferGeometry[]; recess: BufferGeometry } {
  const rows = Array.from({ length: PILLAR_ROWS + 1 }, (_, row) =>
    Array.from({ length: 19 }, (_unused, column) =>
      getPillarPoint(((PILLAR.length - 1) * row) / PILLAR_ROWS, column / 18),
    ),
  );
  /** From the middle of the demister: to the door, along the pillar, and to the driver. */
  const bend = (shape: BufferGeometry, [row, column]: Spot) => {
    const { position } = shape.attributes;
    const get = (a: number, b: number) =>
      new Vector3(...getPillarPoint(row + a, column + b));
    const center = get(0, 0);
    const alongSize = center.distanceTo(get(0.1, 0)) / 0.1;
    const acrossSize = center.distanceTo(get(0, 0.05)) / 0.05;

    for (let index = 0; index < position.count; index++) {
      const a = position.getY(index) / alongSize;
      const b = position.getX(index) / acrossSize;
      const point = get(a, b);
      const along = get(a + 0.05, b).sub(get(a - 0.05, b));
      const across = get(a, b + 0.02).sub(get(a, b - 0.02));
      const normal = across.cross(along).normalize();

      if (normal.x > 0) {
        normal.negate();
      }
      point.addScaledVector(normal, position.getZ(index));
      position.setXYZ(index, ...point.toArray());
    }
    shape.computeVertexNormals();
    return shape;
  };
  const grille: Spot = [3.05, 0.5];
  const field = createOutline(createRectangle(54, 104), 9, [
    createHole(createRectangle(46, 96), 6),
  ]);
  const blades = Array.from({ length: 9 }, (_, index) => {
    const y = (index - 4) * 10.3;
    return [-1, 1].map((side) =>
      createPlate(
        createOutline(
          [
            [side * 1, y - 2.6],
            [side * 24, y + 1.6],
            [side * 24, y + 3],
            [side * 1, y + 1.4],
          ],
          0.4,
        ),
        5,
        0.6,
        2,
      ),
    );
  }).flat();
  const rib = createSweep(
    createCurve(
      [
        [1.5, -48, 3],
        [-1.5, 0, 3],
        [1.5, 48, 3],
      ],
      14,
    ),
    createRectangle(3, 5.5),
    { up: [0, 0, 1] },
  );
  const mark = createPlate(
    createOutline(createRectangle(22, 26), 6, [
      createHole(createRectangle(19.5, 23.5), 5),
    ]),
    0.9,
    0.4,
  );

  return {
    cover: [
      createSurface(rows),
      ...[createPlate(field, 7, 2, 4, 3), ...blades, rib].map((shape) =>
        bend(shape, grille),
      ),
      bend(mark, [7.6, 0.4]),
    ],
    recess: bend(
      createPlate(createOutline(createRectangle(48, 98), 6), 0.6, 0.2),
      grille,
    ),
  };
}

/** The closest point of a line. */
function getNearest(line: Point[], from: Point): Point {
  const start = new Vector3(...from);
  const distances = line.map((point) =>
    start.distanceToSquared(new Vector3(...point)),
  );
  return line[distances.indexOf(Math.min(...distances))];
}
