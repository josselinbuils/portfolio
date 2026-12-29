import {
  draw,
  makeBaseBox,
  makeCylinder,
  makeSphere,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type Point3 } from '../../../types/Feature';
import { checkPrint } from './checkPrint';

describe('checkPrint', () => {
  const NOZZLE = 0.4;
  const DOWN: Point3 = [0, 0, -1];

  const makeBox = (
    width: number,
    depth: number,
    height: number,
    position: Point3 = [0, 0, 0],
  ) => makeBaseBox(width, depth, height).translate(position);

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it('measures a body on its bed', () => {
    const { bed, size, volume } = checkPrint(
      makeBox(10, 20, 30, [5, 0, 7]),
      NOZZLE,
      [1, 0, 0],
    );
    expect(size.map(Math.round)).toEqual([20, 30, 10]);
    expect(bed.origin.map(Math.round)).toEqual([10, 0, 22]);
    expect(volume).toBeCloseTo(6000);
  });

  it('holds what hangs in the air from what is below', () => {
    // An arm over the bed, that goes over the foot on one side
    const shape = makeBox(20, 20, 40)
      .fuse(makeBox(100, 20, 10, [0, 0, 40]))
      .fuse(makeBox(20, 20, 10, [40, 0, 0]));
    const { overhang, supportArea, supports } = checkPrint(shape, NOZZLE, DOWN);
    const lengths = new Set<number>();

    for (let index = 0; index < supports.length; index += 6) {
      lengths.add(Math.round(supports[index + 2] - supports[index + 5]));
    }
    expect(supportArea).toBeCloseTo(2 * 40 * 20);
    expect([...lengths].sort((a, b) => a - b)).toEqual([30, 40]);
    expect(overhang?.normal.map(Math.round)).toEqual([0, 0, -1]);
  });

  it.each([
    ['a chamfer', makeSlope, 0],
    ['a small hole', () => makeHole(10), 0],
    ['a large hole', () => makeHole(30), 20 * 30 * Math.SQRT1_2],
    ['a short bridge', () => makeSlot(8), 0],
    ['a long bridge', () => makeSlot(16), 16 * 20],
    ['a slanted bridge', () => makeSlot(8, 5).rotate(22), 0],
    ['a thin rim', () => makeArm(0.8, 20), 0],
    // Narrow too, but only held by its end
    ['a pin', () => makeArm(8, 3), 8 * 3],
    ['the bottom of a small hole', () => makeScrewHole(8, 0), 0],
    ['a hole for the head of an M3 screw', () => makeScrewHole(6, 3.4), 19.2],
    ['a hole for the head of an M5 screw', () => makeScrewHole(10, 5.5), 54.8],
  ])('tells whether %s needs supports', (_, makeShape, area) => {
    const { supportArea } = checkPrint(makeShape(), NOZZLE, DOWN);

    // The round faces are made of flat ones
    expect(Math.abs(supportArea - area)).toBeLessThanOrEqual(0.01 * area);
  });

  it('finds the walls that are too thin, but not the edges of a wedge', () => {
    const getThinArea = (thickness: number) => {
      const { thinnestWall, thinWalls } = checkPrint(
        makeBox(40, 40, 5).fuse(makeBox(40, thickness, 25)),
        NOZZLE,
      );
      expect(thinnestWall?.thickness).toBeCloseTo(thickness);

      return thinWalls.length;
    };
    expect(getThinArea(0.6)).toBeGreaterThan(0);
    expect(getThinArea(0.8)).toBe(0);
    const wedge = draw()
      .lineTo([30, 0])
      .lineTo([30, 10])
      .close()
      .sketchOnPlane()
      .extrude(20) as Shape3D;
    expect(checkPrint(wedge, NOZZLE).thinnestWall?.thickness).toBeCloseTo(20);
  });

  it('proposes the large sides that need the fewest supports', () => {
    // A table, on its small feet or turned over
    const table = makeBox(100, 60, 5, [0, 0, 40])
      .fuse(makeBox(5, 5, 40, [40, 20, 0]))
      .fuse(makeBox(5, 5, 40, [-40, -20, 0]));
    const { bed, bestSides } = checkPrint(table, NOZZLE);

    expect(bed.normal.map((value) => Math.round(value) + 0)).toEqual([
      0, 0, -1,
    ]);
    expect(bestSides).toHaveLength(1);
    expect(bestSides[0].supportArea).toBe(0);
    expect(checkPrint(makeSphere(5), NOZZLE).bestSides).toEqual([]);
  });

  /** Sticks out of a block. */
  function makeArm(length: number, width: number): Shape3D {
    return makeBox(20, 20, 40).fuse(
      makeBox(length, width, 5, [10 + length / 2, 0, 20]),
    );
  }

  function makeHole(diameter: number): Shape3D {
    return makeBox(60, 20, 60).cut(
      makeCylinder(diameter / 2, 60, [0, -30, 30], [0, 1, 0]),
    );
  }

  function makeSlope(): Shape3D {
    return makeBox(20, 20, 20).chamfer(5);
  }

  /** From below, through a plate. */
  function makeScrewHole(headDiameter: number, diameter: number): Shape3D {
    const plate = makeBox(40, 40, 8).cut(makeCylinder(headDiameter / 2, 4));
    return diameter > 0 ? plate.cut(makeCylinder(diameter / 2, 8)) : plate;
  }

  function makeSlot(width: number, depth = 20): Shape3D {
    return makeBox(60, depth, 30).cut(makeBox(width, 60, 15));
  }
});
