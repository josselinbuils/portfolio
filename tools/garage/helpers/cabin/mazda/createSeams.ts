import { type BufferGeometry, type Vector3 } from 'three';

import { type Part } from '../../createParts';
import { type NamedBody } from '../../createRaceNodes';
import { type Point } from '../../rider/fields';
import { createProbe, type Probe } from '../bodies';
import { createPart, createStitches, createTube } from '../shapes';
import { COLORS } from './colors';

/** What the seams of the project follow, and where the leather is, seen from its other side. */
const SEAMS: {
  axis: number;
  inwards: Point;
  names: RegExp;
  /** Of the rows, from the fold, in millimetres. */
  rows: number[];
  shift: Point;
}[] = [
  {
    axis: 2,
    inwards: [0, -1, 0],
    names: /^cushion seam/i,
    rows: [-3.5, 3.5],
    shift: [1, 0, 0],
  },
  {
    axis: 2,
    inwards: [0, -1, 0],
    names: /^cushion side seam/i,
    rows: [3],
    shift: [1, 0, 0],
  },
  {
    axis: 1,
    inwards: [0, -0.25, -0.97],
    names: /^seat back seam/i,
    rows: [-3.5, 3.5],
    shift: [1, 0, 0],
  },
  {
    axis: 1,
    inwards: [0, -0.25, -0.97],
    names: /^seat back side seam/i,
    rows: [3],
    shift: [1, 0, 0],
  },
  {
    axis: 0,
    inwards: [0, 0, -1],
    names: /^headrest seam/i,
    rows: [-3, 3],
    shift: [0, 1, 0],
  },
];
/** Of the seams of the back, which do not go over the one of the headrest. */
const TOP = 908;

/** Real stitches where the project has red lines on the seats. */
export function createSeams(bodies: NamedBody[]): Part[] {
  const probe = createProbe(bodies, /^seat (back|cushion) (left|right)$/i);
  const folds: BufferGeometry[] = [];
  const stitches: BufferGeometry[] = [];

  for (const { axis, inwards, names, rows, shift } of SEAMS) {
    for (const body of bodies.filter(({ name }) => names.test(name))) {
      const line = getLine(body, axis).filter(
        ([, up]) => axis !== 1 || up < TOP,
      );
      const lay = (offset: number) =>
        layLine(probe, line, inwards, shift, offset);

      folds.push(createTube(lay(0).points, 0.8, { segments: 5 }));

      for (const row of rows) {
        const { normals, points } = lay(row);
        stitches.push(
          createStitches(
            points,
            (point) => getClosest(points, normals, point),
            {
              width: 1.3,
            },
          ),
        );
      }
    }
  }
  return [
    createPart('leather', COLORS.rubber, ...folds),
    createPart('stitch', COLORS.thread, ...stitches),
  ];
}

function getClosest(
  points: Point[],
  normals: Vector3[],
  { x, y, z }: Vector3,
): Vector3 {
  const distances = points.map(([left, up, forward]) =>
    Math.hypot(left - x, up - y, forward - z),
  );
  return normals[distances.indexOf(Math.min(...distances))];
}

/** The middle of a long body, along an axis. */
function getLine({ body: { vertices } }: NamedBody, axis: number): Point[] {
  const COUNT = 26;
  const points = Array.from(
    { length: vertices.length / 3 },
    (_, index): Point => [
      vertices[3 * index],
      vertices[3 * index + 2],
      -vertices[3 * index + 1],
    ],
  );
  const places = points.map((point) => point[axis]);
  const start = places.reduce((a, b) => Math.min(a, b));
  const length = places.reduce((a, b) => Math.max(a, b)) - start;
  const groups = Map.groupBy(points, (point) =>
    Math.min(Math.floor((COUNT * (point[axis] - start)) / length), COUNT - 1),
  );

  return [...groups]
    .toSorted(([first], [second]) => first - second)
    .map(
      ([, group]) =>
        [0, 1, 2].map(
          (place) =>
            group.reduce((sum, point) => sum + point[place], 0) / group.length,
        ) as Point,
    );
}

function layLine(
  probe: Probe,
  line: Point[],
  inwards: Point,
  shift: Point,
  offset: number,
) {
  const REACH = 60;
  const hits = line.flatMap((point) => {
    const start = point.map(
      (value, axis) => value + offset * shift[axis] - REACH * inwards[axis],
    ) as Point;
    return probe(start, inwards) ?? [];
  });

  return {
    normals: hits.map(({ normal }) => normal),
    points: hits.map(({ point }) => point),
  };
}
