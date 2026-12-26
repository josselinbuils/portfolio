import {
  draw,
  type Edge,
  makeBaseBox,
  makeCylinder,
  measureVolume,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type Point2, type Point3 } from '../../types/Feature';
import { deleteFaces } from './deleteFaces';
import { roundEdges } from './roundEdges';
import { type Rounding } from './roundings';
import { isValid } from './runBoolean';

const ANGLE = (16 * Math.PI) / 180;
const SLOPE = Math.tan(ANGLE);
const TILTED_LENGTH = 30 / Math.cos(ANGLE);

describe('roundEdges', () => {
  /** What a fillet removes from a square edge, and how far it is on average. */
  const getSection = (radius: number) => ({
    area: radius ** 2 * (1 - Math.PI / 4),
    depth: (radius * (10 - 3 * Math.PI)) / (12 - 3 * Math.PI),
  });

  /** Extrudes an outline along the X axis. */
  const extrude = (points: Point2[], length: number, start = 0) =>
    points
      .slice(1)
      .reduce((pen, point) => pen.lineTo(point), draw(points[0]))
      .close()
      .sketchOnPlane('YZ', start)
      .extrude(length)
      .asShape3D();

  const findEdge = ({ edges }: Shape3D, middle: Point3): Edge =>
    edges.find(
      (edge) =>
        Math.hypot(
          ...edge
            .pointAt(0.5)
            .toTuple()
            .map((value, axis) => value - middle[axis]),
        ) < 1e-3,
    )!;

  /** Rounds the edges at each place in turn, and measures what it changes. */
  const createRounder = () => {
    const roundings: Rounding[] = [];

    return (
      body: Shape3D,
      size: number,
      middles: Point3[],
      type: Rounding['type'] = 'fillet',
    ) => {
      const edges = middles.map((middle) => findEdge(body, middle));
      const rounding = { bodyId: 'body', edges, size, type };
      const result = roundEdges(body, rounding, roundings);
      // The feature that made the edges knows it too
      roundings.push(rounding, rounding);
      expect(isValid(result)).toBe(true);

      return { change: measureVolume(result) - measureVolume(body), result };
    };
  };

  /** A rounded block, then another one that goes on down a slope. */
  const createBentBlock = (
    round: ReturnType<typeof createRounder>,
    offset = 0,
  ) =>
    round(makeBaseBox(60, 30, 30).translate(30, 15, 0), 6, [
      [0, 15, 30],
      [60, 15, 30],
    ]).result.fuse(
      extrude(
        [
          [30, 0],
          [60, 0],
          [60, 30 - 30 * SLOPE],
          [30, 30],
        ],
        60 + offset,
      ),
    );

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it('goes on from a fillet at a slight angle', () => {
    const round = createRounder();
    const { area, depth } = getSection(6);
    const middleHeight = 30 - 15 * SLOPE;
    // Both fillets are cut where they meet, half of the angle each
    const expectedChange =
      -area * (TILTED_LENGTH + depth * SLOPE - 2 * depth * Math.tan(ANGLE / 2));

    const left = round(createBentBlock(round), 6, [[0, 45, middleHeight]]);
    expect(left.change).toBeCloseTo(expectedChange, 2);

    const right = round(left.result, 6, [[60, 45, middleHeight]]);
    expect(right.change).toBeCloseTo(expectedChange, 2);

    // Then between both of them
    const ridge = round(right.result, 5, [[30, 30, 30]]);
    const ridgeArea = 25 * (Math.tan(ANGLE / 2) - ANGLE / 2);
    expect(ridge.change).toBeLessThan(-48 * ridgeArea);
    expect(ridge.change).toBeGreaterThan(-68 * ridgeArea);
  });

  it('does not bring a deleted fillet back', () => {
    const round = createRounder();
    const body = createBentBlock(round);
    const sharpBody = deleteFaces(
      body,
      new Set(
        body.faces
          .filter(({ geomType }) => geomType === 'CYLINDRE')
          .map(({ hashCode }) => hashCode),
      ),
    );
    const { change } = round(sharpBody, 6, [[0, 45, 30 - 15 * SLOPE]]);

    expect(change).toBeLessThan(-0.9 * getSection(6).area * TILTED_LENGTH);
    expect(change).toBeGreaterThan(-1.5 * getSection(6).area * TILTED_LENGTH);
  });

  it('ends on a fillet that is not quite in line', () => {
    const round = createRounder();
    const { area } = getSection(6);
    const { change, result } = round(createBentBlock(round, 0.0034), 6, [
      [60.0034, 45, 30 - 15 * SLOPE],
    ]);

    expect(change).toBeCloseTo(-area * TILTED_LENGTH, 2);
    expect(() => round(result, 5, [[30, 30, 30]])).toThrow(
      'Two faces are out of line by 0.0034 mm where the fillet ends',
    );
  });

  it('ends in an inside corner on a fillet at a slight angle', () => {
    const round = createRounder();
    const drop = 0.1662;
    const block = makeBaseBox(40, 60, 60)
      .translate(20, 30, 0)
      .cut(makeBaseBox(40, 21, 30).translate(30, 9.5, 10));
    const flat = round(block, 3, [[10, 10, 40]]);
    expect(flat.change).toBeCloseTo(20 * getSection(3).area, 2);

    const { change } = round(
      flat.result.cut(
        extrude(
          [
            [20, 10],
            [50, 10],
            [50, 40 - drop - 30 * SLOPE],
            [20, 40 - drop],
          ],
          40,
          10,
        ),
      ),
      3,
      [[10, 35, 40 - drop - 15 * SLOPE]],
    );
    expect(change).toBeCloseTo(TILTED_LENGTH * getSection(3).area, 2);
  });

  it.each([
    ['one corner', [0]],
    ['both corners', [0, 137]],
  ])(
    'rounds %s of a thin plate up to the pocket and to the bent face behind',
    (_, positions) => {
      const [pocketDepth, side, tip] = [1, 4, 14];
      const plate = extrude(
        [
          [0, 0],
          [0, 3],
          [60, 3],
          [60, -10],
          [8, 0],
        ],
        137,
      ).cut(
        makeBaseBox(137 - 2 * side, 60, pocketDepth).translate(
          137 / 2,
          tip + 30,
          3 - pocketDepth,
        ),
      );
      // What is out of the arc, by thin strips across the plate
      const count = 100_000;
      const removed = Array.from({ length: count }, (__, index) => {
        const y = ((index + 0.5) * 30) / count;
        const width = 30 - Math.sqrt(30 ** 2 - (30 - y) ** 2);
        const thickness = 3 + (Math.max(0, y - 8) * 10) / 52;
        const pocketWidth = y > tip ? Math.max(0, width - side) : 0;

        return ((thickness * width - pocketDepth * pocketWidth) * 30) / count;
      }).reduce((sum, volume) => sum + volume, 0);
      const { change } = createRounder()(
        plate,
        30,
        positions.map((x) => [x, 0, 1.5]),
      );

      expect(change / positions.length).toBeCloseTo(-removed, 2);
    },
  );

  describe('corners', () => {
    const [width, depth, height, radius] = [40, 30, 10, 2];
    const isVertical = (edge: Edge) =>
      edge.geomType === 'LINE' && Math.abs(edge.tangentAt(0.5).z) > 0.9;
    const isOnTop = (edge: Edge) =>
      [0.2, 0.8].every(
        (position) => Math.abs(edge.pointAt(position).z - height) < 1e-6,
      );
    const getMiddles = (
      { edges }: Shape3D,
      isPicked: (edge: Edge) => boolean,
    ) => edges.filter(isPicked).map((edge) => edge.pointAt(0.5).toTuple());

    // Quarters of cylinders along the top, and of spheres in its corners
    const [innerWidth, innerDepth] = [width - 2 * radius, depth - 2 * radius];
    const roundVolume =
      (width * depth - (4 - Math.PI) * radius ** 2) * (height - radius) +
      innerWidth * innerDepth * radius +
      ((innerWidth + innerDepth) * Math.PI * radius ** 2) / 2 +
      (2 * Math.PI * radius ** 3) / 3;

    it.each([
      ['the sides after the top', [isOnTop, isVertical]],
      ['the top after the sides', [isVertical, isOnTop]],
    ])('rounds %s', (_, picks) => {
      const round = createRounder();
      const body = picks.reduce(
        (result, isPicked) =>
          round(result, radius, getMiddles(result, isPicked)).result,
        makeBaseBox(width, depth, height),
      );
      expect(measureVolume(body)).toBeCloseTo(roundVolume, 2);
    });

    it('rounds each side after the top', () => {
      const round = createRounder();
      const box = makeBaseBox(width, depth, height);
      const top = round(box, radius, getMiddles(box, isOnTop)).result;
      const body = getMiddles(top, isVertical).reduce(
        (result, middle) => round(result, radius, [middle]).result,
        top,
      );
      expect(measureVolume(body)).toBeCloseTo(roundVolume, 2);
    });

    it('rounds the sides after the top and what came in between', () => {
      const round = createRounder();
      const box = makeBaseBox(width, depth, height);
      const hole = makeCylinder(3, height);
      const top = round(box, radius, getMiddles(box, isOnTop)).result;
      const isOutside = (edge: Edge) =>
        isVertical(edge) && Math.abs(edge.pointAt(0.5).x) > 10;
      const drilled = top.cut(hole);
      const body = round(
        drilled,
        radius,
        getMiddles(drilled, isOutside),
      ).result;
      const holeVolume = 9 * Math.PI * height;

      expect(measureVolume(body)).toBeCloseTo(roundVolume - holeVolume, 2);

      // Another fillet comes in between, that the sides do not touch
      const otherRound = createRounder();
      const drilledBox = box.cut(hole);
      const isHoleBottom = (edge: Edge) =>
        edge.geomType === 'CIRCLE' && edge.pointAt(0).z < 1e-6;
      const holeRounding = otherRound(
        otherRound(
          drilledBox,
          radius,
          getMiddles(
            drilledBox,
            (edge) => isOnTop(edge) && edge.geomType === 'LINE',
          ),
        ).result,
        1,
        getMiddles(drilledBox, isHoleBottom),
      );
      expect(holeRounding.change).toBeLessThan(0);

      const otherBody = otherRound(
        holeRounding.result,
        radius,
        getMiddles(holeRounding.result, isOutside),
      ).result;
      expect(measureVolume(otherBody)).toBeCloseTo(
        roundVolume - holeVolume + holeRounding.change,
        2,
      );
    });

    it('rounds the sides after a sloping top with a round corner', () => {
      // The kernel only approximates the fillet along the ellipse
      const block = extrude(
        [
          [0, 0],
          [30, 0],
          [30, 15],
          [0, 20],
        ],
        40,
      ).fillet(8, (edge) => edge.inDirection('Z').containsPoint([40, 30, 5]));
      const isSlope = (edge: Edge) =>
        [0.2, 0.5, 0.8].every((position) => {
          const { y, z } = edge.pointAt(position);
          return Math.abs(z - (20 - y / 6)) < 1e-6;
        });
      const isCorner = (edge: Edge) =>
        isVertical(edge) &&
        edge.pointAt(0.5).x < 1e-6 &&
        edge.pointAt(0.5).y < 1e-6;
      const round = createRounder();
      const atOnce = round(
        block,
        0.5,
        getMiddles(block, (edge) => isSlope(edge) || isCorner(edge)),
      );
      const top = round(block, 0.5, getMiddles(block, isSlope));
      const side = round(top.result, 0.5, getMiddles(top.result, isCorner));

      expect(side.change).toBeLessThan(0);
      expect(top.change + side.change).toBeCloseTo(atOnce.change, 4);
    });

    it('explains why larger sides cannot end on the top', () => {
      const round = createRounder();
      const box = makeBaseBox(width, depth, height);
      const { result } = round(box, radius, getMiddles(box, isOnTop));

      expect(() => round(result, 3, getMiddles(result, isVertical))).toThrow(
        'The fillet cannot end on the rounded edges it meets',
      );
    });
  });

  it('uses up the whole top of a thin wall', () => {
    const wall = makeBaseBox(40, 2, 10);
    const { change } = createRounder()(wall, 1, [
      [0, -1, 10],
      [0, 1, 10],
    ]);

    expect(change).toBeCloseTo(-2 * 40 * getSection(1).area, 2);
  });

  it.each(['chamfer', 'fillet'] as const)(
    'refuses a %s larger than the faces',
    (type) => {
      expect(() =>
        createRounder()(makeBaseBox(20, 20, 5), 8, [[0, -10, 5]], type),
      ).toThrow(WebAssembly.Exception);
    },
  );
});
