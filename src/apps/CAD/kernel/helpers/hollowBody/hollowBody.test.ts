import {
  compoundShapes,
  draw,
  type Face,
  makeBaseBox,
  makeCylinder,
  makeSphere,
  makeVertex,
  measureDistanceBetween,
  measureVolume,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type Point3 } from '../../../types/Feature';
import { isValid } from '../runBoolean';
import { hollowBody } from './hollowBody';

describe('hollowBody', () => {
  const [length, width, height] = [60, 40, 30];
  const createBox = () => makeBaseBox(length, width, height);
  const createCone = () =>
    draw([0, 0])
      .lineTo([20, 0])
      .lineTo([10, 30])
      .lineTo([0, 30])
      .close()
      .sketchOnPlane('XZ')
      .revolve()
      .asShape3D();
  /** Its section is a trapezium, which is wider at the bottom. */
  const createSlopes = () =>
    draw([0, 0])
      .lineTo([60, 0])
      .lineTo([45, 30])
      .lineTo([15, 30])
      .close()
      .sketchOnPlane('XZ')
      .extrude(40)
      .asShape3D();
  const createStep = () =>
    createBox().fuse(makeBaseBox(20, width, 20).translate(-20, 0, height));
  const createWave = () =>
    draw([0, 0])
      .smoothSplineTo([30, 10], { startTangent: [1, 1] })
      .smoothSplineTo([60, 0], { endTangent: [1, -1] })
      .lineTo([60, -25])
      .lineTo([0, -25])
      .close()
      .sketchOnPlane('XY')
      .extrude(30)
      .asShape3D();

  const isAtHeight = (z: number) => (face: Face) =>
    face.geomType === 'PLANE' && Math.abs(face.center.z - z) < 1e-6;
  const isTop = isAtHeight(height);
  const hollow = (
    body: Shape3D,
    thickness: number,
    isOpen: (face: Face) => boolean = () => false,
  ) =>
    hollowBody(
      body,
      new Set(body.faces.filter(isOpen).map(({ hashCode }) => hashCode)),
      thickness,
    );

  /**
   * Exact distances from the points of the inside to the outside, but where the
   * walls stop near an open face.
   */
  const measureWalls = (
    body: Shape3D,
    result: Shape3D,
    thickness: number,
    isOpen: (face: Face) => boolean = () => false,
  ): number[] => {
    const skin = compoundShapes(body.faces.filter((face) => !isOpen(face)));
    const openFaces = body.faces.filter(isOpen);
    const { vertices } = result.mesh({ angularTolerance: 0.3, tolerance: 0.1 });
    const points = [
      // Some of them are in a hole of their face
      ...result.faces.flatMap((face) => {
        const point = face.pointOnSurface(0.5, 0.5).toTuple();
        const isOnFace = measureDistanceBetween(makeVertex(point), face) < 1e-6;

        return isOnFace ? [point] : [];
      }),
      ...Array.from(
        { length: vertices.length / 3 },
        (_, index) => vertices.slice(3 * index, 3 * index + 3) as Point3,
      ),
    ];

    return points.map(makeVertex).flatMap((point) => {
      const distance = measureDistanceBetween(point, skin);
      const isOnRim = openFaces.some(
        (face) => measureDistanceBetween(point, face) < thickness - 1e-4,
      );
      return distance < 1e-4 || isOnRim ? [] : [distance];
    });
  };

  /** Of a box whose edges are all rounded. */
  const getRoundedVolume = (sides: number[], radius: number) => {
    const [a, b, c] = sides.map((side) => side - 2 * radius);

    return (
      a * b * c +
      2 * radius * (a * b + b * c + c * a) +
      Math.PI * radius ** 2 * (a + b + c) +
      (4 / 3) * Math.PI * radius ** 3
    );
  };

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each<
    [
      string,
      () => Shape3D,
      thickness: number,
      isOpen: ((face: Face) => boolean) | undefined,
      emptied?: number,
    ]
  >([
    ['a closed box', createBox, 2, undefined, 56 * 36 * 26],
    ['an open box', createBox, 2, isTop, 56 * 36 * 28],
    [
      'a tube',
      createBox,
      3,
      (face) => isTop(face) || isAtHeight(0)(face),
      54 * 34 * 30,
    ],
    [
      'an open cylinder',
      () => makeCylinder(20, height),
      1.5,
      isTop,
      Math.PI * 18.5 ** 2 * 28.5,
    ],
    ['a ball', () => makeSphere(20), 2, undefined, (4 / 3) * Math.PI * 18 ** 3],
    [
      'a box with rounded edges',
      () => createBox().fillet(5),
      2,
      undefined,
      getRoundedVolume([56, 36, 26], 3),
    ],
    [
      'an open box with rounded edges',
      () => createBox().fillet(5),
      2,
      isTop,
      getRoundedVolume([56, 36, 26], 3) + 2 * 50 * 30,
    ],
    [
      'a box whose edges are as round as the walls are thick',
      () => createBox().fillet(2),
      2,
      undefined,
      56 * 36 * 26,
    ],
    [
      'a box whose edges are less round',
      () => createBox().fillet(1),
      2,
      undefined,
      56 * 36 * 26,
    ],
    ['a box with chamfers', () => createBox().chamfer(4), 2, undefined],
    [
      'an open box with holes',
      () => createBox().cut(makeCylinder(5, 100, [10, 0, -10])),
      2,
      isTop,
      (56 * 36 - Math.PI * 7 ** 2) * 28,
    ],
    ['slopes', createSlopes, 2, undefined],
    ['open slopes', createSlopes, 2, isTop],
    ['a cone', createCone, 2, isAtHeight(0)],
    [
      'a chamfer around rounded corners',
      () =>
        createBox()
          .fillet(8, (edges) => edges.inDirection('Z'))
          .chamfer(2, (edges) => edges.inPlane('XY', height)),
      2,
      isAtHeight(0),
    ],
    ['an inside corner', createStep, 2, isAtHeight(0)],
    ['a face drawn with a spline', createWave, 2, isTop],
  ])(
    'leaves the same walls all along %s',
    (_, create, thickness, isOpen, emptied) => {
      const body = create();
      const result = hollow(body, thickness, isOpen);
      const walls = measureWalls(body, result, thickness, isOpen);

      expect(isValid(result)).toBe(true);
      expect(result.solids).toHaveLength(1);
      expect(walls.length).toBeGreaterThan(0);
      expect(Math.min(...walls)).toBeCloseTo(thickness, 2);
      expect(Math.max(...walls)).toBeCloseTo(thickness, 2);
      expect([
        undefined,
        expect.closeTo(measureVolume(body) - measureVolume(result), 0),
      ]).toContainEqual(emptied);
    },
  );

  it('tells when the walls would fill the body', () => {
    expect(() => hollow(createBox(), 15)).toThrow('too thin');
  });

  it('refuses to leave a part that nothing holds', () => {
    const body = createBox().cut(makeCylinder(8, 20, [0, 0, 15]));

    expect(() => hollow(body, 2, isTop)).toThrow('no longer be held');
  });
});
