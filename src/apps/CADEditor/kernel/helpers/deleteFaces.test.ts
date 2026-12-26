import {
  draw,
  type Face,
  makeBaseBox,
  makeCylinder,
  makeSphere,
  measureVolume,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type Point3 } from '../../types/Feature';
import { deleteFaces } from './deleteFaces';
import { isValid } from './runBoolean';

const PLATE_VOLUME = 40 * 30 * 10;
const TUBE_VOLUME = Math.PI * 10 ** 2 * 40;

describe('deleteFaces', () => {
  const createPlate = () => makeBaseBox(40, 30, 10);
  const createTube = () => makeCylinder(10, 40);
  const createCone = () =>
    draw([0, 0])
      .lineTo([10, 0])
      .lineTo([5, 20])
      .lineTo([0, 20])
      .close()
      .sketchOnPlane('XZ')
      .revolve()
      .asShape3D();
  const createStep = () =>
    createPlate().fuse(makeBaseBox(10, 30, 20).translate(-15, 0, 10));

  const drill = (
    body: Shape3D,
    radius: number,
    origin: Point3,
    direction: Point3 = [0, 0, 1],
  ) => body.cut(makeCylinder(radius, 100, origin, direction));

  const isCurved = ({ geomType }: Face) => geomType !== 'PLANE';
  const isAtHeight = (height: number) => (face: Face) =>
    !isCurved(face) && Math.abs(face.center.z - height) < 1e-6;
  /** Faces that are inside of the outline of the plate. */
  const isInside = ({ center: { x, y, z } }: Face) =>
    Math.abs(x) < 6 && Math.abs(y) < 6 && z > 4 && z !== 10;

  const remove = (body: Shape3D, isDeleted: (face: Face) => boolean) =>
    deleteFaces(
      body,
      new Set(body.faces.filter(isDeleted).map(({ hashCode }) => hashCode)),
    );

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each<
    [string, () => Shape3D, (face: Face) => boolean, number, faces: number]
  >([
    [
      'a fillet',
      () =>
        createPlate().fillet(3, (edge) =>
          edge.inPlane('XY', 10).inDirection('X'),
        ),
      (face) => isCurved(face) && face.center.y > 0,
      PLATE_VOLUME - 40 * 9 * (1 - Math.PI / 4),
      7,
    ],
    [
      'fillets that meet in the corners',
      () => createPlate().fillet(2),
      isCurved,
      PLATE_VOLUME,
      6,
    ],
    [
      'a fillet in an inside corner',
      () =>
        createStep().fillet(3, (edge) =>
          edge.inDirection('Y').containsPoint([-10, 0, 10]),
        ),
      isCurved,
      PLATE_VOLUME + 10 * 30 * 20,
      8,
    ],
    [
      'the fillet of a round edge',
      () => createTube().fillet(3, (edge) => edge.inPlane('XY', 40)),
      ({ geomType }) => geomType === 'TORUS',
      TUBE_VOLUME,
      3,
    ],
    [
      'chamfers',
      () =>
        createPlate().chamfer(3, (edge) =>
          edge.inPlane('XY', 10).inDirection('X'),
        ),
      (face) => Math.abs(Math.abs(face.normalAt().z) - Math.SQRT1_2) < 1e-6,
      PLATE_VOLUME,
      6,
    ],
    [
      'the chamfer of a hole',
      () =>
        drill(createPlate(), 4, [0, 0, 0]).chamfer(1, (edge) =>
          edge.inPlane('XY', 10).ofCurveType('CIRCLE'),
        ),
      ({ geomType }) => geomType === 'CONE',
      PLATE_VOLUME - 160 * Math.PI,
      7,
    ],
    [
      'a through hole',
      () => drill(createPlate(), 4, [0, 0, 0]),
      isCurved,
      PLATE_VOLUME,
      6,
    ],
    [
      'one hole out of two',
      () => drill(drill(createPlate(), 3, [-10, 0, 0]), 3, [10, 0, 0]),
      (face) => isCurved(face) && face.center.x < 0,
      PLATE_VOLUME - 90 * Math.PI,
      7,
    ],
    [
      'a blind hole',
      () => drill(createPlate(), 4, [0, 0, 4]),
      (face) => isCurved(face) || isAtHeight(4)(face),
      PLATE_VOLUME,
      6,
    ],
    [
      'a hole through a cylinder',
      () => drill(createTube(), 3, [-50, 0, 20], [1, 0, 0]),
      (face) => isCurved(face) && face.boundingBox.height < 10,
      TUBE_VOLUME,
      3,
    ],
    [
      'a hole through a cone',
      () => drill(createCone(), 2, [-50, 0, 8], [1, 0, 0]),
      ({ geomType }) => geomType === 'CYLINDRE',
      ((100 + 50 + 25) * Math.PI * 20) / 3,
      3,
    ],
    [
      'a hole through a sphere',
      () => drill(makeSphere(10), 3, [0, 0, -50]),
      ({ geomType }) => geomType === 'CYLINDRE',
      (4000 * Math.PI) / 3,
      1,
    ],
    [
      'a boss',
      () => createPlate().fuse(makeCylinder(4, 6, [0, 0, 10])),
      (face) => isCurved(face) || isAtHeight(16)(face),
      PLATE_VOLUME,
      6,
    ],
    [
      'a pocket',
      () => createPlate().cut(makeBaseBox(10, 8, 5).translate(0, 0, 5)),
      isInside,
      PLATE_VOLUME,
      6,
    ],
  ])(
    'deletes %s',
    (_, createBody, isDeleted, expectedVolume, expectedFaceCount) => {
      const result = remove(createBody(), isDeleted);

      expect(isValid(result)).toBe(true);
      expect(measureVolume(result)).toBeCloseTo(expectedVolume, 3);
      expect(result.faces).toHaveLength(expectedFaceCount);
    },
  );

  it.each<[string, () => Shape3D, (face: Face) => boolean]>([
    ['the side of a box', createPlate, isAtHeight(10)],
    [
      'only the bottom of a hole',
      () => drill(createPlate(), 4, [0, 0, 4]),
      isAtHeight(4),
    ],
    ['the round face of a cylinder', createTube, isCurved],
    ['every face', createPlate, () => true],
  ])('refuses to delete %s', (_, createBody, isDeleted) => {
    expect(() => remove(createBody(), isDeleted)).toThrow(
      /The faces around do not meet|The body cannot be closed/,
    );
  });
});
