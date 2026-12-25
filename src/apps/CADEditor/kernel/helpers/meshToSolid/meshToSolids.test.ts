import {
  type AnyShape,
  compoundShapes,
  draw,
  drawPolysides,
  makeBaseBox,
  makeCylinder,
  makeSphere,
  measureVolume,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { SAMPLE_FEATURES } from '../../../store/sampleFeatures';
import { applyFeature } from '../applyFeature';
import { rebuildTimeline } from '../rebuildTimeline';
import { meshToSolids } from './meshToSolids';

describe('meshToSolids', () => {
  const COARSE = { angularTolerance: 0.5, tolerance: 1 };
  const FINE = { angularTolerance: 0.1, tolerance: 0.01 };
  const HEADER_SIZE = 84;
  const TRIANGLE_SIZE = 50;

  const createPlate = () => makeBaseBox(60, 40, 20);

  const createDrilledPlate = () =>
    createPlate().cut(makeCylinder(8, 30, [0, 0, -5]));

  const createMesh = async (
    shape: AnyShape,
    options: { angularTolerance: number; binary?: boolean; tolerance: number },
  ) => shape.blobSTL({ binary: true, ...options }).arrayBuffer();

  /** Keeps the start of a binary file. */
  const cutMesh = (mesh: ArrayBuffer, triangleCount: number) => {
    const part = mesh.slice(0, HEADER_SIZE + triangleCount * TRIANGLE_SIZE);
    new DataView(part).setUint32(HEADER_SIZE - 4, triangleCount, true);
    return part;
  };

  const countFaces = (solids: Shape3D[]) => {
    const types = solids.flatMap(({ faces }) =>
      faces.map(({ geomType }) => geomType),
    );
    return Object.fromEntries(
      [...Map.groupBy(types, (type) => type)].map(([type, { length }]) => [
        type,
        length,
      ]),
    );
  };

  const getVolume = (solids: Shape3D[]) =>
    solids.reduce((sum, solid) => sum + measureVolume(solid), 0);

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each<[string, () => Shape3D]>([
    ['a plate', createPlate],
    ['a hole', createDrilledPlate],
    [
      'a blind hole with a conical end',
      () =>
        createPlate().cut(
          draw([0, 5])
            .lineTo([4, 8])
            .lineTo([4, 25])
            .lineTo([0, 25])
            .close()
            .sketchOnPlane('XZ')
            .revolve()
            .asShape3D(),
        ),
    ],
    ['a boss', () => createPlate().fuse(makeCylinder(8, 10, [0, 0, 20]))],
    [
      'straight fillets',
      () => createPlate().fillet(5, (edge) => edge.inDirection('Z')),
    ],
    ['chamfers', () => createPlate().chamfer(2)],
    [
      'fillets around a boss',
      () =>
        createPlate()
          .fuse(makeCylinder(8, 10, [0, 0, 20]))
          .fillet(2, (edge) => edge.ofCurveType('CIRCLE')),
    ],
    ['fillets that meet on spheres', () => createPlate().fillet(3)],
    [
      'crossing holes',
      () =>
        createDrilledPlate().cut(makeCylinder(5, 80, [-40, 0, 10], [1, 0, 0])),
    ],
    [
      'an oblique cut',
      () =>
        makeCylinder(10, 40).cut(
          makeBaseBox(60, 60, 60)
            .rotate(30, [0, 0, 0], [1, 0, 0])
            .translate(0, 0, 30),
        ),
    ],
    ['a sphere', () => createPlate().fuse(makeSphere(10).translate(0, 0, 20))],
    [
      'an axis that is not aligned',
      () => createDrilledPlate().rotate(33, [1, 2, 3], [1, 1, 0.3]),
    ],
    [
      'a hexagonal prism, whose sides stay flat',
      () => drawPolysides(10, 6).sketchOnPlane().extrude(5).asShape3D(),
    ],
  ])('finds the faces of %s', async (_, createShape) => {
    const shape = createShape();
    const meshes = await Promise.all([
      createMesh(shape, COARSE),
      createMesh(shape, { ...COARSE, binary: false }),
      createMesh(shape, FINE),
    ]);

    for (const mesh of meshes) {
      const solids = meshToSolids(mesh);

      expect(solids).toHaveLength(1);
      expect(countFaces(solids)).toEqual(countFaces([shape]));
      expect(getVolume(solids) / measureVolume(shape)).toBeCloseTo(1, 4);
    }
  });

  it('does not mistake triangles that are coplanar by chance for a flat face', async () => {
    const shape = createPlate().fillet(6);
    const mesh = await createMesh(shape, {
      angularTolerance: 0.05,
      tolerance: 0.005,
    });

    expect(countFaces(meshToSolids(mesh))).toEqual(countFaces([shape]));
  });

  it('refuses at once an organic shape that is too detailed', () => {
    const size = 200;
    const getPoint = (row: number, column: number) => {
      const [x, y] = [column / size, row / size];
      return [x, y, 0.1 * Math.sin(20 * x) * Math.cos(17 * y)];
    };
    const triangles = Array.from({ length: size * size }, (_, index) => {
      const [row, column] = [Math.floor(index / size), index % size];
      const corner = getPoint(row, column);
      const opposite = getPoint(row + 1, column + 1);

      return [
        [corner, getPoint(row, column + 1), opposite],
        [corner, opposite, getPoint(row + 1, column)],
      ];
    }).flat();
    const view = new DataView(
      new ArrayBuffer(HEADER_SIZE + triangles.length * TRIANGLE_SIZE),
    );
    view.setUint32(HEADER_SIZE - 4, triangles.length, true);
    triangles.forEach((triangle, index) =>
      triangle
        .flat()
        .forEach((value, position) =>
          view.setFloat32(
            HEADER_SIZE + index * TRIANGLE_SIZE + 12 + position * 4,
            value,
            true,
          ),
        ),
    );

    expect(() => meshToSolids(view.buffer)).toThrow('too detailed');
  });

  it('finds the bodies and the faces of the sample', async () => {
    const steps = await rebuildTimeline(
      SAMPLE_FEATURES,
      [],
      { bodies: new Map(), sketches: new Map() },
      applyFeature,
      String,
    );
    const bodies = [...steps.at(-1)!.state.bodies.values()];
    const solids = meshToSolids(
      await createMesh(
        compoundShapes(bodies.map((body) => body.clone())),
        FINE,
      ),
    );

    expect(solids).toHaveLength(bodies.length);
    expect(countFaces(solids)).toEqual(countFaces(bodies));
    expect(getVolume(solids) / getVolume(bodies)).toBeCloseTo(1, 5);
  });

  it('gives solids that can be edited', async () => {
    const [solid] = meshToSolids(await createMesh(createDrilledPlate(), FINE));
    const edited = solid
      .cut(makeCylinder(3, 30, [20, 10, -5]))
      .fillet(2, (edge) => edge.inDirection('Z').ofLength(20));

    expect(countFaces([edited])).toEqual({ CYLINDRE: 6, PLANE: 6 });
  });

  it('separates the bodies that touch each other, but keeps the cavities', async () => {
    const createBox = (size: number, x: number, z = 0) =>
      makeBaseBox(size, size, size).translate(x, 0, z);
    const mesh = await createMesh(
      compoundShapes([
        createBox(10, 0).cut(createBox(4, 0, 3)),
        createBox(10, 10),
      ]),
      FINE,
    );

    expect(meshToSolids(mesh).map(measureVolume)).toEqual([
      expect.closeTo(936, 3),
      expect.closeTo(1000, 3),
    ]);
  });

  it('turns the bodies that are inside out', async () => {
    const mesh = await createMesh(createDrilledPlate(), FINE);
    const bytes = new Uint8Array(mesh);

    for (
      let offset = HEADER_SIZE;
      offset < bytes.length;
      offset += TRIANGLE_SIZE
    ) {
      // Swaps the last two corners of the triangle
      const corner = bytes.slice(offset + 24, offset + 36);
      bytes.copyWithin(offset + 24, offset + 36, offset + 48);
      bytes.set(corner, offset + 36);
    }
    const solids = meshToSolids(mesh);

    expect(countFaces(solids)).toEqual({ CYLINDRE: 1, PLANE: 6 });
    expect(getVolume(solids)).toBeCloseTo(
      measureVolume(createDrilledPlate()),
      1,
    );
  });

  it('keeps the triangles of an open mesh, merged when they are coplanar', async () => {
    const mesh = await createMesh(createPlate(), FINE);

    expect(countFaces(meshToSolids(cutMesh(mesh, 10)))).toEqual({ PLANE: 5 });
  });

  it('refuses what is not a mesh', async () => {
    const mesh = await createMesh(createPlate(), FINE);

    for (const buffer of [
      new ArrayBuffer(0),
      new TextEncoder().encode('Not a mesh').buffer,
      cutMesh(mesh, 0),
      mesh.slice(0, 500),
    ]) {
      expect(() => meshToSolids(buffer)).toThrow(
        'This STL file could not be read.',
      );
    }
  });
});
