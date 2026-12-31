import {
  exportSTEP,
  makeBaseBox,
  measureVolume,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { SAMPLE_FEATURES } from '../../store/sampleFeatures';
import {
  type Feature,
  type FeatureOf,
  type Point2,
  type RevolveAxis,
  type SketchContent,
  type SketchShape,
} from '../../types/Feature';
import { type MeshEdge, type Plane } from '../../types/Model';
import { projectEdge } from '../../utils/projectEdge';
import {
  createEdgeRefs,
  createFaceRef,
  createSeatRef,
} from '../../utils/topologyRefs';
import { applyFeature, INITIAL_STATE } from './applyFeature';
import { meshShape } from './meshShape';
import { rebuildTimeline } from './rebuildTimeline';

describe('applyFeature', () => {
  const rebuild = async (features: Feature[]) =>
    rebuildTimeline(features, [], INITIAL_STATE, applyFeature, (error) =>
      error instanceof Error ? error.message : 'Kernel error',
    );

  const getErrors = (steps: Awaited<ReturnType<typeof rebuild>>) =>
    steps.flatMap(({ error, feature }) =>
      error === undefined ? [] : [`${feature.name}: ${error}`],
    );

  const toDataUrl = async (blob: Blob) =>
    `data:;base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  const createBlock = (height: number): FeatureOf<'box'> => ({
    depth: 30,
    height,
    id: 'block',
    name: 'Block',
    operation: 'new',
    targetId: '',
    type: 'box',
    width: 40,
    x: 0,
    y: 0,
    z: 0,
  });

  it('keeps the walls of a hollow body once it has changed', async () => {
    const hole: Feature = {
      diameter: 6,
      height: 100,
      id: 'hole',
      name: 'Hole',
      operation: 'cut',
      targetId: 'block',
      type: 'cylinder',
      x: 5,
      y: 0,
      z: 0,
    };
    const getBody = async (features: Feature[]) =>
      (await rebuild(features)).at(-1)!.state.bodies.get('block')!;
    const mesh = meshShape(await getBody([createBlock(20)]));
    const index = mesh.faces.findIndex(({ normal }) => normal?.[2] === 1);
    const hollow: Feature = {
      bodyId: 'block',
      faces: [
        createSeatRef({ bodyId: 'block', index, kind: 'face' }, [
          { ...mesh, id: 'block' },
        ])!,
      ],
      id: 'hollow',
      name: 'Hollow',
      thickness: 2,
      type: 'hollow',
    };
    const getEmptied = async (features: Feature[]) =>
      measureVolume(await getBody(features)) -
      measureVolume(await getBody([...features, hollow]));

    expect(await getEmptied([createBlock(20)])).toBeCloseTo(36 * 26 * 18, 3);
    expect(await getEmptied([createBlock(30)])).toBeCloseTo(36 * 26 * 28, 3);
    // The open face is no longer the same, but it is still at the same height
    expect(await getEmptied([createBlock(20), hole])).toBeCloseTo(
      (36 * 26 - 25 * Math.PI) * 18,
      3,
    );
    // The hole comes after
    expect(getErrors(await rebuild([createBlock(20), hollow, hole]))).toEqual(
      [],
    );
  });

  it('cuts a body into a box and its lid', async () => {
    const lid: FeatureOf<'lid'> = {
      bodyId: 'block',
      gap: 0.2,
      height: 15,
      id: 'lid',
      join: 'none',
      lip: 4,
      name: 'Lid',
      pin: 5,
      plane: 'XY',
      type: 'lid',
    };
    const getVolumes = async (features: Feature[]) =>
      [...(await rebuild(features)).at(-1)!.state.bodies].map(([id, body]) => [
        id,
        Math.round(measureVolume(body)),
      ]);

    expect(await getVolumes([createBlock(20), lid])).toEqual([
      ['block', 40 * 30 * 15],
      ['lid', 40 * 30 * 5],
    ]);
    expect(await getVolumes([createBlock(30), lid])).toEqual([
      ['block', 40 * 30 * 15],
      ['lid', 40 * 30 * 15],
    ]);

    // The lid keeps its height when the body changes
    const { bodies } = (await rebuild([createBlock(20)]))[0].state;
    const mesh = { ...meshShape(bodies.get('block')!), id: 'block' };
    const index = mesh.faces.findIndex(({ normal }) => normal?.[2] === 1);
    const plane = createFaceRef({ bodyId: 'block', index, kind: 'face' }, [
      mesh,
    ])!;
    expect(
      await getVolumes([
        createBlock(30),
        { ...lid, height: 2, isFromFace: true, plane },
      ]),
    ).toEqual([
      ['block', 40 * 30 * 28],
      ['lid', 40 * 30 * 2],
    ]);
    expect(
      (
        await getVolumes([
          createBlock(20),
          { ...lid, height: 20, join: 'pins', plane: 'YZ' },
        ])
      ).map(([id]) => id),
    ).toEqual(['block', 'lid', 'lid/2', 'lid/3']);
    expect(getErrors(await rebuild([createBlock(10), lid]))).toEqual([
      'Lid: The cut is out of the body, which is 10.0 mm high there.',
    ]);
  });

  it('leaves nothing where a slanted face is cut', async () => {
    const wedge: Feature[] = [
      {
        id: 'side',
        name: 'Side',
        offset: 0,
        plane: 'YZ',
        shapes: [
          {
            points: [
              [0, 0],
              [100, 0],
              [100, 76.2],
              [0, 45],
            ],
            type: 'polyline',
          },
        ],
        type: 'sketch',
      },
      {
        distance: 100,
        id: 'wedge',
        name: 'Wedge',
        operation: 'new',
        sketchId: 'side',
        targetId: '',
        throughAll: false,
        type: 'extrude',
      },
    ];
    const { faces } = meshShape(
      (await rebuild(wedge)).at(-1)!.state.bodies.get('wedge')!,
    );
    const index = faces.findIndex(({ normal }) => normal && normal[2] > 0.5);
    const { center, normal } = faces[index];
    const steps = await rebuild([
      ...wedge,
      {
        id: 'top',
        name: 'Top',
        offset: 0,
        plane: {
          bodyId: 'wedge',
          center,
          count: faces.length,
          index,
          normal: normal!,
        },
        shapes: [{ height: 60, type: 'rectangle', width: 60, x: 50, y: 80 }],
        type: 'sketch',
      },
      {
        distance: -10,
        id: 'cut',
        name: 'Cut',
        operation: 'cut',
        sketchId: 'top',
        targetId: 'wedge',
        throughAll: false,
        type: 'extrude',
      },
    ]);
    const body = steps.at(-1)!.state.bodies.get('wedge')!;

    expect(getErrors(steps)).toEqual([]);
    // The ones of the wedge, and of the pocket
    expect(meshShape(body).faces).toHaveLength(11);
  });

  it('extrudes the lines that close a shape', async () => {
    const corners: Point2[] = [
      [0, 0],
      [30, 0],
      [30, 20],
      [0, 20],
    ];
    const shapes = corners.map((corner, index): SketchShape => ({
      points: [corner, corners[(index + 1) % 4]],
      type: 'line',
    }));
    const createPart = (sketchShapes: SketchShape[]): Feature[] => [
      {
        id: 'sketch',
        name: 'Sketch',
        offset: 0,
        plane: 'XY',
        shapes: sketchShapes,
        type: 'sketch',
      },
      {
        distance: 10,
        id: 'extrude',
        name: 'Extrude',
        operation: 'new',
        sketchId: 'sketch',
        targetId: '',
        throughAll: false,
        type: 'extrude',
      },
    ];
    const steps = await rebuild(createPart(shapes));

    expect(
      measureVolume(steps.at(-1)!.state.bodies.get('extrude')!),
    ).toBeCloseTo(6000, 3);
    expect(getErrors(await rebuild(createPart(shapes.slice(1))))).toEqual([
      'Extrude: The lines of the sketch it uses do not form a closed shape.',
    ]);
  });

  it('extrudes the picked parts of a sketch', async () => {
    const createSquare = (size: number): SketchShape => ({
      height: size,
      type: 'rectangle',
      width: size,
      x: 0,
      y: 0,
    });
    const extrude = async (profiles?: number[]) => {
      const steps = await rebuild([
        {
          id: 'sketch',
          name: 'Sketch',
          offset: 0,
          plane: 'XY',
          shapes: [createSquare(20), createSquare(30), createSquare(10)],
          type: 'sketch',
        },
        {
          distance: 1,
          id: 'extrude',
          name: 'Extrude',
          operation: 'new',
          profiles,
          sketchId: 'sketch',
          targetId: '',
          throughAll: false,
          type: 'extrude',
        },
      ]);
      const body = steps.at(-1)!.state.bodies.get('extrude');

      return body ? Math.round(measureVolume(body)) : getErrors(steps);
    };

    // One square out of two is a hole
    expect(await extrude()).toBe(500 + 100);
    expect(await extrude([0])).toBe(300);
    expect(await extrude([2])).toBe(100);
    expect(await extrude([1, 0])).toBe(800);
    expect(await extrude([0, 1, 2])).toBe(900);
    expect(await extrude([])).toEqual([
      'Extrude: Click the parts of the sketch to use.',
    ]);
  });

  it('extrudes arcs and rounded corners', async () => {
    const getVolume = async (sketch: SketchContent) => {
      const steps = await rebuild([
        {
          ...sketch,
          id: 'sketch',
          name: 'Sketch',
          offset: 0,
          plane: 'XY',
          type: 'sketch',
        },
        {
          distance: 1,
          id: 'extrude',
          name: 'Extrude',
          operation: 'new',
          sketchId: 'sketch',
          targetId: '',
          throughAll: false,
          type: 'extrude',
        },
      ]);
      return measureVolume(steps.at(-1)!.state.bodies.get('extrude')!);
    };
    const ends: Point2[] = [
      [-10, 0],
      [10, 0],
    ];

    // Most of a disc of 25 mm, above a line
    expect(
      await getVolume({
        shapes: [
          { height: 20, points: ends, type: 'arc' },
          { points: ends, type: 'line' },
        ],
      }),
    ).toBeCloseTo(12.5 ** 2 * (Math.PI - Math.asin(0.8)) + 10 * 7.5, 3);
    // The sides of 20 are only made of arcs
    expect(
      await getVolume({
        constraints: [0, 1, 2, 3].map((index) => ({
          entities: [{ index, kind: 'point', shape: 0 }],
          measure: 'fillet',
          offset: [0, 0],
          type: 'size',
          value: 10,
        })),
        shapes: [{ height: 20, type: 'rectangle', width: 40, x: 0, y: 0 }],
      }),
    ).toBeCloseTo(20 * 20 + 100 * Math.PI, 3);
  });

  it('extrudes a face of a body, both ways', async () => {
    const box: Feature = {
      depth: 20,
      height: 10,
      id: 'box',
      name: 'Box',
      operation: 'new',
      targetId: '',
      type: 'box',
      width: 30,
      x: 0,
      y: 0,
      z: 0,
    };
    const mesh = meshShape((await rebuild([box]))[0].state.bodies.get('box')!);
    const index = mesh.faces.findIndex(({ normal }) => normal?.[2] === 1);
    const extrude: FeatureOf<'extrude'> = {
      distance: 5,
      face: createFaceRef({ bodyId: 'box', index, kind: 'face' }, [
        { ...mesh, id: 'box' },
      ]),
      id: 'extrude',
      name: 'Extrude',
      operation: 'join',
      sketchId: '',
      targetId: 'box',
      throughAll: false,
      type: 'extrude',
    };
    const getVolume = async (feature: Feature) =>
      measureVolume(
        (await rebuild([box, feature]))[1].state.bodies.get('box')!,
      );

    expect(mesh.faces[index].edges).toHaveLength(4);
    expect(await getVolume(extrude)).toBeCloseTo(9000, 3);
    expect(
      await getVolume({ ...extrude, distance: -4, operation: 'cut' }),
    ).toBeCloseTo(3600, 3);
  });

  it('deletes a hole again once the body has changed', async () => {
    const plate: FeatureOf<'box'> = {
      depth: 30,
      height: 10,
      id: 'plate',
      name: 'Plate',
      operation: 'new',
      targetId: '',
      type: 'box',
      width: 40,
      x: 0,
      y: 0,
      z: 0,
    };
    const createHole = (x: number): FeatureOf<'cylinder'> => ({
      diameter: 6,
      height: 10,
      id: `hole ${x}`,
      name: 'Hole',
      operation: 'cut',
      targetId: 'plate',
      type: 'cylinder',
      x,
      y: 0,
      z: 0,
    });
    const steps = await rebuild([plate, createHole(10)]);
    const mesh = meshShape(steps[1].state.bodies.get('plate')!);
    const deletion: Feature = {
      faces: [
        createSeatRef(
          {
            bodyId: 'plate',
            index: mesh.faces.findIndex(({ normal }) => !normal),
            kind: 'face',
          },
          [{ ...mesh, id: 'plate' }],
        )!,
      ],
      id: 'deletion',
      name: 'Deletion',
      type: 'deleteFace',
    };
    const getVolume = async (features: Feature[]) => {
      const { state } = (await rebuild(features)).at(-1)!;
      return measureVolume(state.bodies.get('plate')!);
    };

    expect(await getVolume([plate, createHole(10), deletion])).toBeCloseTo(
      12_000,
      3,
    );
    // Another hole comes before
    expect(
      await getVolume([plate, createHole(-10), createHole(10), deletion]),
    ).toBeCloseTo(12_000 - 90 * Math.PI, 3);
    expect(
      getErrors(
        await rebuild([plate, createHole(-10), createHole(0), deletion]),
      ),
    ).toEqual([
      'Deletion: A face it uses no longer exists. Edit it to pick the faces again.',
    ]);
  });

  it('deletes bodies, even the ones that no longer exist', async () => {
    const [box, other] = ['box', 'other'].map((id): Feature => ({
      depth: 10,
      height: 10,
      id,
      name: 'Box',
      operation: 'new',
      targetId: '',
      type: 'box',
      width: 10,
      x: 0,
      y: 0,
      z: 0,
    }));
    const deletion: Feature = {
      bodyIds: ['box', 'missing'],
      id: 'deletion',
      name: 'Deletion',
      type: 'deleteBody',
    };
    const mirror: Feature = {
      bodyId: 'box',
      id: 'mirror',
      name: 'Mirror',
      operation: 'new',
      plane: 'YZ',
      type: 'mirror',
    };
    const steps = await rebuild([box, other, deletion, mirror]);

    expect([...steps[1].state.bodies.keys()]).toEqual(['box', 'other']);
    expect([...steps[2].state.bodies.keys()]).toEqual(['other']);
    // Only what needs a deleted body fails
    expect(getErrors(steps)).toEqual([
      'Mirror: The body it applies to no longer exists.',
    ]);
  });

  it('revolves a sketch once its axis is picked', async () => {
    const sketch: Feature = {
      id: 'sketch',
      name: 'Sketch',
      offset: 0,
      plane: 'XY',
      shapes: [{ height: 10, type: 'rectangle', width: 4, x: 5, y: 0 }],
      type: 'sketch',
    };
    const revolve: FeatureOf<'revolve'> = {
      angle: 360,
      id: 'revolve',
      name: 'Revolve',
      operation: 'new',
      sketchId: 'sketch',
      targetId: '',
      type: 'revolve',
    };
    const revolveAround = async (axis?: RevolveAxis) => {
      const steps = await rebuild([sketch, { ...revolve, axis }]);
      const body = steps[1].state.bodies.get('revolve');

      return body ? measureVolume(body) : getErrors(steps);
    };

    expect(await revolveAround()).toEqual([]);
    // A tube, then a cylinder around a side of the rectangle
    expect(await revolveAround('vertical')).toBeCloseTo(400 * Math.PI, 3);
    expect(
      await revolveAround({ index: 1, kind: 'edge', shape: 0 }),
    ).toBeCloseTo(160 * Math.PI, 3);
    expect(await revolveAround({ index: 0, kind: 'edge', shape: 1 })).toEqual([
      'Revolve: The axis it uses no longer exists.',
    ]);
  });

  it('revolves around a side that ends with round corners', async () => {
    const revolveAround = async (bottom: number) => {
      const corner = 10 * (1 - Math.SQRT1_2);
      const steps = await rebuild([
        {
          id: 'sketch',
          name: 'Sketch',
          offset: 0,
          plane: 'XY',
          shapes: [
            {
              points: [
                [10, 0],
                [90, 0],
              ],
              type: 'line',
            },
            {
              height: -corner,
              points: [
                [90, 0],
                [100, 10],
              ],
              type: 'arc',
            },
            {
              points: [
                [100, 10],
                [100, 70],
              ],
              type: 'line',
            },
            {
              height: -corner,
              points: [
                [100, 70],
                [90, 80],
              ],
              type: 'arc',
            },
            {
              points: [
                [90, 80],
                [10, 80],
              ],
              type: 'line',
            },
            {
              height: -corner,
              points: [
                [10, 80],
                [0, 70],
              ],
              type: 'arc',
            },
            {
              points: [
                [0, 70],
                [0, 10],
              ],
              type: 'line',
            },
            {
              height: -corner,
              points: [
                [0, 10],
                [10, 0],
              ],
              type: 'arc',
            },
            {
              construction: true,
              points: [
                [0, bottom],
                [100, bottom],
              ],
              type: 'line',
            },
          ],
          type: 'sketch',
        },
        {
          angle: 10,
          axis: { index: 0, kind: 'edge', shape: 8 },
          id: 'revolve',
          name: 'Revolve',
          operation: 'new',
          sketchId: 'sketch',
          targetId: '',
          type: 'revolve',
        },
      ]);
      const body = steps[1].state.bodies.get('revolve');

      return body ? measureVolume(body) : getErrors(steps);
    };
    const area = 100 * 80 - (4 - Math.PI) * 10 ** 2;

    expect(await revolveAround(0)).toBeCloseTo((area * 40 * Math.PI) / 18, 1);
    expect(await revolveAround(5)).toEqual([
      'Revolve: The profile cannot turn around this axis, which must not go through it.',
    ]);
  });

  it('keeps a sketch at the same distance of an edge that moves', async () => {
    const createBox = (width: number): Feature => ({
      depth: 30,
      height: 10,
      id: 'box',
      name: 'Box',
      operation: 'new',
      targetId: '',
      type: 'box',
      width,
      x: 0,
      y: 0,
      z: 0,
    });
    const [{ state }] = await rebuild([createBox(40)]);
    const mesh = meshShape(state.bodies.get('box')!);
    const plane = { normal: [0, 0, 1], origin: [0, 0, 10] } satisfies Plane;
    const isRight = ({ center: [x, , z] }: MeshEdge) => x === 20 && z === 10;
    const index = mesh.edges.findIndex(isRight);
    const topIndex = mesh.faces.findIndex(({ normal }) => normal?.[2] === 1);
    const top = { bodyId: 'box', index: topIndex, kind: 'face' } as const;
    const right = { bodyId: 'box', index, kind: 'edge' } as const;
    const bodies = [{ ...mesh, id: 'box' }];
    const line = projectEdge(mesh, mesh.edges[index], plane)!;
    const sketch: FeatureOf<'sketch'> = {
      constraints: [
        {
          entities: [
            { index: 0, kind: 'point', shape: 0 },
            { index: 0, kind: 'edge', shape: 1 },
          ],
          measure: 'distance',
          offset: [0, 0],
          type: 'size',
          value: 5,
        },
      ],
      id: 'sketch',
      name: 'Sketch',
      offset: 0,
      plane: createFaceRef(top, bodies)!,
      shapes: [
        { diameter: 4, type: 'circle', x: 15, y: 0 },
        { ...line, source: createEdgeRefs([right], bodies)[0] },
      ],
      type: 'sketch',
    };
    const getShapes = async (width: number) =>
      (await rebuild([createBox(width), sketch]))[1].state.sketches.get(
        'sketch',
      )?.shapes;

    expect(line).toMatchObject({ type: 'line' });
    expect(await getShapes(40)).toBe(sketch.shapes);
    // The circle crosses its previous side of the edge without changing side
    expect(await getShapes(10)).toMatchObject([
      { diameter: 4, x: 0, y: 0 },
      { source: sketch.shapes[1].source },
    ]);
  });

  it('rebuilds the sample part when its first sketch changes', async () => {
    const sketch = SAMPLE_FEATURES[0] as FeatureOf<'sketch'>;
    const plate = sketch.shapes[0] as Extract<
      SketchShape,
      { type: 'rectangle' }
    >;
    const steps = await rebuild(SAMPLE_FEATURES);
    const newSteps = await rebuild(
      SAMPLE_FEATURES.with(0, {
        ...sketch,
        shapes: sketch.shapes.with(0, { ...plate, width: plate.width + 20 }),
      }),
    );
    const getWidth = (items: typeof steps) =>
      items.at(-1)?.state.bodies.get(SAMPLE_FEATURES[1].id)?.boundingBox.width;

    expect(getErrors(steps)).toEqual([]);
    expect(getErrors(newSteps)).toEqual([]);
    expect(getWidth(steps)).toBeCloseTo(plate.width, 3);
    expect(getWidth(newSteps)).toBeCloseTo(plate.width + 20, 3);
  });

  it('reads back the STEP and STL files', async () => {
    const box = makeBaseBox(10, 20, 30);
    const base = { name: 'Import', type: 'import' } as const;
    const [step, stl] = await Promise.all([
      toDataUrl(exportSTEP([{ shape: box }])),
      toDataUrl(box.blobSTL({ binary: true })),
    ]);
    const steps = await rebuild([
      { ...base, data: step, format: 'step', id: 'step' },
      { ...base, data: stl, format: 'stl', id: 'stl' },
    ]);
    const bodies = [...steps[1].state.bodies.values()];

    expect(getErrors(steps)).toEqual([]);
    expect(bodies.map(measureVolume)).toEqual([
      expect.closeTo(6000, 3),
      expect.closeTo(6000, 3),
    ]);
    // The triangles of a same plane are merged
    expect(bodies.map(({ faces }) => faces.length)).toEqual([6, 6]);
  });

  it('gives the names and the looks that a file has to its bodies', async () => {
    const box = makeBaseBox(10, 10, 10);
    const file = exportSTEP([
      { color: '#ff0000', name: 'Box', shape: box },
      { color: '#ffffff', name: 'Lid', shape: box.clone().translateX(20) },
      { color: '#ff0000', name: 'Box', shape: box.clone().translateX(40) },
    ]);
    const [{ state }] = await rebuild([
      {
        data: await toDataUrl(file),
        format: 'step',
        id: 'step',
        name: 'Boxes.step',
        type: 'import',
      },
    ]);
    const { bodyLooks = {}, bodyNames = {} } =
      state.importedLabels.get('step')!;

    expect(
      [...state.bodies].map(([id, { boundingBox }]) => [
        bodyNames[id],
        bodyLooks[id],
        Math.round(boundingBox.center[0]),
      ]),
    ).toEqual([
      ['Box', { color: '#ff0000' }, 0],
      ['Lid', { color: '#ffffff' }, 20],
      ['Box (2)', { color: '#ff0000' }, 40],
    ]);
  });

  describe('move and assemble an imported file', () => {
    const move: FeatureOf<'move'> = {
      bodyId: 'file/2',
      id: 'move',
      isWhole: true,
      name: 'Move',
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      type: 'move',
      x: 0,
      y: 0,
      z: 5,
    };
    let base: Feature[];

    const getCenters = async (...features: Feature[]) => {
      const steps = await rebuild([...base, ...features]);
      expect(getErrors(steps)).toEqual([]);

      return Object.fromEntries(
        [...steps.at(-1)!.state.bodies].map(([id, { boundingBox }]) => [
          id,
          boundingBox.center.map((value) => Math.round(value) + 0),
        ]),
      );
    };

    beforeAll(async () => {
      const box = makeBaseBox(10, 10, 10);
      const file = exportSTEP([
        { shape: box },
        { shape: box.clone().translateX(20) },
      ]);
      base = [
        {
          depth: 10,
          height: 10,
          id: 'table',
          name: 'Table',
          operation: 'new',
          targetId: '',
          type: 'box',
          width: 10,
          x: 0,
          y: 50,
          z: 0,
        },
        {
          data: await toDataUrl(file),
          format: 'step',
          id: 'file',
          name: 'Boxes.step',
          type: 'import',
        },
      ];
    });

    it('moves all its bodies, or a single one', async () => {
      expect(await getCenters(move)).toEqual({
        file: [0, 0, 10],
        'file/2': [20, 0, 10],
        table: [0, 50, 5],
      });
      expect(await getCenters({ ...move, isWhole: undefined })).toEqual({
        file: [0, 0, 5],
        'file/2': [20, 0, 10],
        table: [0, 50, 5],
      });
      // Or a group, without the bodies that no longer exist
      expect(
        await getCenters({ ...move, otherBodyIds: ['table', 'gone'] }),
      ).toEqual({
        file: [0, 0, 5],
        'file/2': [20, 0, 10],
        table: [0, 50, 10],
      });
      // Nothing else follows
      expect(await getCenters({ ...move, bodyId: 'table' })).toEqual({
        file: [0, 0, 5],
        'file/2': [20, 0, 5],
        table: [0, 50, 10],
      });
    });

    it('moves and turns all the bodies of the project', async () => {
      const moveAll: Feature = { ...move, isAll: true, isWhole: undefined };

      expect(await getCenters(moveAll)).toEqual({
        file: [0, 0, 10],
        'file/2': [20, 0, 10],
        table: [0, 50, 10],
      });
      // Around the middle of what they take together
      expect(await getCenters({ ...moveAll, rotationZ: 180, z: 0 })).toEqual({
        file: [20, 50, 5],
        'file/2': [0, 50, 5],
        table: [20, 0, 5],
      });
    });

    it('turns all its bodies around their common center', async () => {
      expect(await getCenters({ ...move, rotationZ: 90, z: 0 })).toEqual({
        file: [10, -10, 5],
        'file/2': [10, 10, 5],
        table: [0, 50, 5],
      });
    });

    it('scales all its bodies from their common base, or a single one', async () => {
      const scale: FeatureOf<'scale'> = {
        bodyId: 'file/2',
        factor: 2,
        id: 'scale',
        isWhole: true,
        name: 'Scale',
        type: 'scale',
      };
      const getVolumes = async (feature: Feature) =>
        [...(await rebuild([...base, feature])).at(-1)!.state.bodies].map(
          ([id, body]) => [id, Math.round(measureVolume(body))],
        );

      expect(await getCenters(scale)).toEqual({
        file: [-10, 0, 10],
        'file/2': [30, 0, 10],
        table: [0, 50, 5],
      });
      expect(await getVolumes(scale)).toEqual([
        ['table', 1000],
        ['file', 8000],
        ['file/2', 8000],
      ]);
      expect(await getCenters({ ...scale, isWhole: false })).toEqual({
        file: [0, 0, 5],
        'file/2': [20, 0, 10],
        table: [0, 50, 5],
      });
      expect(await getVolumes({ ...scale, factor: 0.5 })).toEqual([
        ['table', 1000],
        ['file', 125],
        ['file/2', 125],
      ]);
    });

    it('assembles all its bodies by one of their faces', async () => {
      const steps = await rebuild(base);
      const bodies = [...steps.at(-1)!.state.bodies].map(([id, body]) => ({
        ...meshShape(body),
        id,
      }));
      const pick = (bodyId: string, side: number) => {
        const { faces } = bodies.find(({ id }) => id === bodyId)!;
        const index = faces.findIndex(({ normal }) => normal?.[2] === side);

        return createSeatRef({ bodyId, index, kind: 'face' }, bodies);
      };

      expect(
        await getCenters({
          angle: 0,
          distance: 0,
          from: pick('file/2', -1),
          id: 'assemble',
          isFlipped: false,
          isWhole: true,
          name: 'Assemble',
          to: pick('table', 1),
          type: 'assemble',
        }),
      ).toEqual({
        file: [-20, 50, 15],
        'file/2': [0, 50, 15],
        table: [0, 50, 5],
      });
    });

    it('repeats what goes through its bodies, once they all moved', async () => {
      const groove: FeatureOf<'box'> = {
        depth: 2,
        height: 2,
        id: 'groove',
        name: 'Groove',
        operation: 'cut',
        otherTargetIds: ['file/2'],
        targetId: 'file',
        type: 'box',
        width: 40,
        x: 10,
        y: 0,
        z: 8,
      };
      const row: FeatureOf<'pattern'> = {
        angle: 360,
        axis: 'Y',
        count: 2,
        id: 'row',
        layout: 'row',
        name: 'Row',
        operation: 'new',
        source: { id: 'groove', kind: 'feature' },
        spacing: 3,
        type: 'pattern',
      };
      const steps = await rebuild([...base, groove, move, row]);
      const { bodies } = steps.at(-1)!.state;

      expect(getErrors(steps)).toEqual([]);
      expect(measureVolume(bodies.get('file')!)).toBeCloseTo(1000 - 80);
      expect(measureVolume(bodies.get('file/2')!)).toBeCloseTo(1000 - 80);
    });
  });

  describe('mirror and pattern', () => {
    const createBox = (
      change: Partial<FeatureOf<'box'>> = {},
    ): FeatureOf<'box'> => ({
      depth: 10,
      height: 10,
      id: 'box',
      name: 'Box',
      operation: 'new',
      targetId: '',
      type: 'box',
      width: 10,
      x: 5,
      y: 0,
      z: 0,
      ...change,
    });
    const createPattern = (
      change: Partial<FeatureOf<'pattern'>> = {},
    ): FeatureOf<'pattern'> => ({
      angle: 360,
      axis: 'X',
      count: 3,
      id: 'pattern',
      layout: 'row',
      name: 'Pattern',
      operation: 'new',
      source: { id: 'hole', kind: 'feature' },
      spacing: 20,
      type: 'pattern',
      ...change,
    });
    const plate = createBox({ depth: 100, id: 'plate', width: 100, x: 0 });
    const hole: FeatureOf<'cylinder'> = {
      diameter: 8,
      height: 10,
      id: 'hole',
      name: 'Hole',
      operation: 'cut',
      targetId: 'plate',
      type: 'cylinder',
      x: -40,
      y: -40,
      z: 0,
    };

    const build = async (features: Feature[]) => {
      const steps = await rebuild(features);
      expect(getErrors(steps)).toEqual([]);

      return steps.at(-1)!.state.bodies;
    };
    const countHoles = (body: Shape3D) =>
      (100 * 100 * 10 - measureVolume(body)) / (Math.PI * 4 ** 2 * 10);

    it('mirrors a body', async () => {
      const mirror: FeatureOf<'mirror'> = {
        bodyId: 'box',
        id: 'mirror',
        name: 'Mirror',
        operation: 'new',
        plane: 'YZ',
        type: 'mirror',
      };
      const bodies = await build([createBox(), mirror]);
      const joined = await build([
        createBox(),
        { ...mirror, operation: 'join' },
      ]);

      expect([...bodies.keys()]).toEqual(['box', 'mirror']);
      expect(bodies.get('mirror')!.boundingBox.center[0]).toBeCloseTo(-5);
      expect([...joined.keys()]).toEqual(['box']);
      expect(measureVolume(joined.get('box')!)).toBeCloseTo(2000);
      expect(joined.get('box')!.faces).toHaveLength(6);
    });

    it('repeats a hole on a grid', async () => {
      const bodies = await build([
        plate,
        hole,
        createPattern(),
        createPattern({
          axis: 'Y',
          count: 4,
          id: 'grid',
          source: { id: 'pattern', kind: 'feature' },
        }),
      ]);

      expect([...bodies.keys()]).toEqual(['plate']);
      expect(countHoles(bodies.get('plate')!)).toBeCloseTo(12);
    });

    it('repeats a hole around an axis', async () => {
      const count = async (angle: number) => {
        const bodies = await build([
          plate,
          hole,
          createPattern({ angle, axis: 'Z', count: 4, layout: 'circle' }),
        ]);
        return countHoles(bodies.get('plate')!);
      };

      expect(await count(360)).toBeCloseTo(4);
      // Two of the copies are out of the plate
      expect(await count(90)).toBeCloseTo(2);
    });

    it('repeats a hole where its body was moved', async () => {
      const bodies = await build([
        plate,
        hole,
        {
          bodyId: 'plate',
          id: 'move',
          name: 'Move',
          rotationX: 0,
          rotationY: 0,
          rotationZ: 0,
          type: 'move',
          x: 0,
          y: 500,
          z: 0,
        },
        createPattern(),
      ]);

      expect(countHoles(bodies.get('plate')!)).toBeCloseTo(3);
    });

    describe('of rounded edges', () => {
      const boss: FeatureOf<'cylinder'> = {
        ...hole,
        height: 20,
        id: 'boss',
        name: 'Boss',
        operation: 'join',
      };

      const roundTop = async (
        features: Feature[],
        type: 'chamfer' | 'fillet',
        height: number,
      ): Promise<FeatureOf<'chamfer' | 'fillet'>> => {
        const body = meshShape((await build(features)).get('plate')!);
        const edges = createEdgeRefs(
          body.edges.flatMap(({ center: [x, , z] }, index) =>
            Math.abs(x - hole.x) < 5 && Math.abs(z - height) < 1e-3
              ? [{ bodyId: 'plate', index, kind: 'edge' }]
              : [],
          ),
          [{ ...body, id: 'plate' }],
        );
        expect(edges).toHaveLength(1);

        return { edges, id: type, name: type, size: 1, type };
      };
      const getVolume = async (features: Feature[]) =>
        measureVolume((await build(features)).get('plate')!);

      it('repeats a boss with its rounded edges', async () => {
        const chamfer = await roundTop([plate, boss], 'chamfer', 20);
        const features = [plate, boss, chamfer];
        // The edge left by the chamfer
        const fillet = await roundTop(features, 'fillet', 20);
        const volume = await getVolume([...features, fillet]);
        const pattern = createPattern({
          source: { id: 'boss', kind: 'feature' },
        });

        expect(volume).toBeLessThan(await getVolume(features));
        expect(await getVolume([...features, fillet, pattern])).toBeCloseTo(
          3 * volume - 2 * 100 * 100 * 10,
          1,
        );
      });

      it('repeats a boss with its rounded edges once its body is scaled', async () => {
        const fillet = await roundTop([plate, boss], 'fillet', 20);
        const features: Feature[] = [
          plate,
          boss,
          fillet,
          {
            bodyId: 'plate',
            factor: 1.5,
            id: 'scale',
            name: 'Scale',
            type: 'scale',
          },
        ];
        const volume = await getVolume(features);
        const pattern = createPattern({
          source: { id: 'boss', kind: 'feature' },
          spacing: 30,
        });

        expect(volume).toBeCloseTo(
          1.5 ** 3 * (await getVolume([plate, boss, fillet])),
          1,
        );
        expect(await getVolume([...features, pattern])).toBeCloseTo(
          3 * volume - 2 * 1.5 ** 3 * 100 * 100 * 10,
          1,
        );
      });

      it('repeats a rounded edge on what is already repeated', async () => {
        const pattern = createPattern({
          id: 'holes',
          source: { id: 'hole', kind: 'feature' },
        });
        const repeated = [plate, hole, pattern];
        const chamfer = await roundTop([plate, hole], 'chamfer', 10);
        const getRemoved = async (features: Feature[]) =>
          (await getVolume(repeated)) - (await getVolume(features));
        const removed = await getRemoved([...repeated, chamfer]);

        expect(removed).toBeGreaterThan(1);
        expect(
          await getRemoved([
            ...repeated,
            chamfer,
            createPattern({ source: { id: 'chamfer', kind: 'feature' } }),
          ]),
        ).toBeCloseTo(3 * removed, 1);
      });
    });

    it('repeats a body', async () => {
      const source = { id: 'box', kind: 'body' } as const;
      const bodies = await build([createBox(), createPattern({ source })]);
      const joined = await build([
        createBox(),
        createPattern({ operation: 'join', source, spacing: 10 }),
      ]);

      expect([...bodies.keys()]).toEqual(['box', 'pattern', 'pattern/2']);
      expect(bodies.get('pattern/2')!.boundingBox.center[0]).toBeCloseTo(45);
      expect(measureVolume(joined.get('box')!)).toBeCloseTo(3000);
    });
  });
});
