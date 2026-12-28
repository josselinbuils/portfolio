import {
  compoundShapes,
  makeBaseBox,
  makeCylinder,
  measureVolume,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type FileFormat, type Point3 } from '../../types/Feature';
import { getBoundary, getSides } from './closedMesh/getBoundary';
import { getClosedMesh } from './closedMesh/getClosedMesh';
import { exportBodies, type ExportedBody } from './exportBodies';
import { importFile } from './importFile';

describe('exportBodies', () => {
  const near = (value: number, digits = 3): unknown =>
    expect.closeTo(value, digits);

  /** Exports the bodies, then imports the file. */
  const convert = async (
    format: FileFormat,
    bodies: (Partial<ExportedBody> & { shape: Shape3D })[],
  ) => {
    const { file } = await exportBodies(
      format,
      bodies.map((body) => ({
        color: '#a7b6c8',
        material: 'plastic',
        name: 'Body',
        ...body,
      })),
    );
    const data = Buffer.from(await file.arrayBuffer()).toString('base64');

    return (await importFile(format, `data:;base64,${data}`)).map(
      ({ look, name, solid }) => ({
        faceCount: solid.faces.length,
        look,
        name,
        volume: measureVolume(solid),
        x: solid.boundingBox.center[0],
      }),
    );
  };

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each<FileFormat>(['3mf', 'step'])(
    'keeps the names and the colors in a file of format %s',
    async (format) => {
      const box = makeBaseBox(10, 10, 10);
      const hollowBox = makeBaseBox(20, 20, 20)
        .cut(makeBaseBox(10, 10, 10).translate(0, 0, 5))
        .translate(90, 0, 0);
      const solids = await convert(format, [
        { color: '#336699', name: 'L\'été <&> "1"', shape: box },
        // Too dark to be rounded when the kernel converts it
        { color: '#030405', name: 'Copy', shape: box.clone().translateX(30) },
        {
          color: '#cfe8ee',
          material: 'glass',
          name: 'Tube',
          shape: makeCylinder(5, 10, [60, 0, 0]),
        },
        { color: '#ff0000', name: 'Hollow', shape: hollowBox },
      ]);

      expect(solids).toEqual([
        {
          faceCount: 6,
          look: { color: '#336699' },
          name: 'L\'été <&> "1"',
          volume: near(1000),
          x: near(0),
        },
        {
          faceCount: 6,
          look: { color: '#030405' },
          name: 'Copy',
          volume: near(1000),
          x: near(30),
        },
        {
          faceCount: 3,
          look: { color: '#cfe8ee', material: 'glass' },
          name: 'Tube',
          volume: near(Math.PI * 250, 2),
          x: near(60),
        },
        {
          faceCount: 12,
          look: { color: '#ff0000' },
          name: 'Hollow',
          volume: near(7000),
          x: near(90),
        },
      ]);
    },
  );

  it.each<FileFormat>(['3mf', 'step'])(
    'gives the same look to the parts of a body in a file of format %s',
    async (format) => {
      const shape = makeBaseBox(30, 10, 10).cut(makeBaseBox(10, 20, 30));
      const solids = await convert(format, [
        { color: '#336699', name: 'Halves', shape },
        { name: 'Other', shape: makeBaseBox(1, 1, 1).translateX(50) },
      ]);

      expect(solids.map(({ look, name }) => [name, look?.color])).toEqual([
        ['Halves', '#336699'],
        ['Halves', '#336699'],
        ['Other', '#a7b6c8'],
      ]);
    },
  );

  it('keeps the materials in a 3MF file', async () => {
    const [solid] = await convert('3mf', [
      { color: '#112233', material: 'rubber', shape: makeBaseBox(1, 2, 3) },
    ]);

    expect(solid.look).toEqual({ color: '#112233', material: 'rubber' });
  });

  it('only keeps the shapes in an STL file', async () => {
    const solids = await convert('stl', [
      { shape: makeBaseBox(10, 10, 10) },
      { shape: makeBaseBox(10, 10, 10).translateX(30) },
    ]);

    expect(solids).toMatchObject([
      { faceCount: 6, look: undefined, name: undefined },
      { faceCount: 6, look: undefined, name: undefined },
    ]);
  });

  it('lays the bodies side by side on their chosen sides', async () => {
    const plate = () => makeBaseBox(10, 20, 2).translate(5, 6, 7);
    const getBounds = async (format: FileFormat, down?: Point3) => {
      const { file } = await exportBodies(
        format,
        [{ down, shape: plate() }, { shape: plate() }].map((body) => ({
          color: '#a7b6c8',
          material: 'plastic',
          name: 'Plate',
          ...body,
        })),
      );
      const data = Buffer.from(await file.arrayBuffer()).toString('base64');

      return (await importFile(format, `data:;base64,${data}`)).map(
        ({ solid }) =>
          solid.boundingBox.bounds.map((point) =>
            point.map((value) => Math.round(value * 1000) / 1000 + 0),
          ),
      );
    };
    const usualBounds = [
      [0, -4, 7],
      [10, 16, 9],
    ];
    const laidBounds = [
      [
        [-10, -1, 0],
        [10, 1, 10],
      ],
      [
        [20, -10, 0],
        [30, 10, 2],
      ],
    ];

    expect(await getBounds('stl', [1, 0, 0])).toEqual(laidBounds);
    expect(await getBounds('3mf', [1, 0, 0])).toEqual(laidBounds);
    expect(await getBounds('step', [1, 0, 0])).toEqual([
      usualBounds,
      usualBounds,
    ]);
    expect(await getBounds('3mf')).toEqual([usualBounds, usualBounds]);
  });

  it.each<FileFormat>(['3mf', 'step', 'stl'])(
    'keeps the size of a scaled body in a file of format %s',
    async (format) => {
      const [body] = await convert(format, [
        { shape: makeBaseBox(10, 10, 10).scale(25.4, [5, 0, 0]) },
      ]);

      expect(body).toMatchObject({
        faceCount: 6,
        volume: near(254 ** 3, 0),
        x: near(5 - 25.4 * 5),
      });
    },
  );

  it('closes a body with a face too narrow for the kernel to mesh it', () => {
    // The step between the two cylinders, which touch on one side, is a crescent
    const shape = makeCylinder(30, 10).fuse(
      makeCylinder(30.03, 10, [0.03, 0, 10]),
    );
    const { isExact, points, triangles } = getClosedMesh(shape, {
      angularTolerance: 0.1,
      tolerance: 0.01,
    });
    expect(isExact).toBe(true);
    expect(getBoundary(getSides(triangles))).toEqual([]);
    expect(new Set(points.map(String)).size).toBe(points.length);
  });

  it('warns about a body that cannot be closed', async () => {
    const bodies = [
      makeBaseBox(1, 1, 1).faces.slice(1),
      [makeBaseBox(1, 1, 1)],
    ];
    const { warning } = await exportBodies(
      'stl',
      bodies.map((shapes, index) => ({
        color: '#a7b6c8',
        material: 'plastic',
        name: `Body ${index + 1}`,
        shape: compoundShapes(shapes) as Shape3D,
      })),
    );
    expect(warning).toMatch(/^Body 1 could not be meshed properly/);
  });
});
