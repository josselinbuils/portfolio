import { measureVolume, setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  type CornerRef,
  type ExtrusionExtent,
  type FaceRef,
  type Feature,
  type FeatureOf,
  type Point3,
  type SeatRef,
  type SketchShape,
} from '../../types/Feature';
import { type Body } from '../../types/Model';
import {
  createAxisRef,
  createCornerRef,
  createEdgeRefs,
  createFaceRef,
} from '../../utils/topologyRefs';
import { applyFeature, INITIAL_STATE } from './applyFeature';
import { meshShape } from './meshShape';
import { rebuildTimeline } from './rebuildTimeline';

type Options<Type extends 'extrude' | 'revolve'> = Partial<FeatureOf<Type>>;

describe('sweep', () => {
  const rebuild = async (features: Feature[]) => {
    const steps = await rebuildTimeline(
      features,
      [],
      INITIAL_STATE,
      applyFeature,
      (error) => (error instanceof Error ? error.message : 'Kernel error'),
    );
    const { bodies } = steps.at(-1)!.state;

    return {
      bodies: [...bodies].map(([id, shape]): Body => ({
        ...meshShape(shape),
        id,
      })),
      errors: steps.flatMap(({ error }) => error ?? []),
      getBounds: (id: string) =>
        bodies
          .get(id)!
          .boundingBox.bounds.map((point) =>
            point.map((value) => Number(value.toFixed(2))),
          ),
      getVolume: (id: string) =>
        Math.abs(measureVolume(bodies.get(id) ?? expect.fail(`No ${id}`))),
      ids: [...bodies.keys()],
    };
  };

  const createSketch = (
    id: string,
    shapes: SketchShape[],
    offset = 0,
    plane: FeatureOf<'sketch'>['plane'] = 'XY',
  ): Feature => ({ id, name: id, offset, plane, shapes, type: 'sketch' });

  const createRectangle = (
    width: number,
    height: number,
    x = 0,
    y = 0,
  ): SketchShape => ({ height, type: 'rectangle', width, x, y });

  const extrude = (id: string, options: Options<'extrude'>): Feature => ({
    distance: 10,
    id,
    name: id,
    operation: 'new',
    sketchId: 'profile',
    targetId: '',
    throughAll: false,
    type: 'extrude',
    ...options,
  });

  const revolve = (id: string, options: Options<'revolve'>): Feature => ({
    angle: 90,
    id,
    name: id,
    operation: 'new',
    sketchId: 'profile',
    targetId: '',
    type: 'revolve',
    ...options,
  });

  /** Goes from the ground up to a height, around the origin. */
  const createPlate = (height = 10, id = 'plate'): Feature[] => [
    createSketch(`${id} sketch`, [createRectangle(40, 20)]),
    extrude(id, { distance: height, sketchId: `${id} sketch` }),
  ];

  /** Its top goes up from the ground at x = 0 to z = 20 at x = 40, from y = -20 to y = 20. */
  const createWedge = (): Feature[] => [
    createSketch(
      'wedge sketch',
      [
        {
          points: [
            [0, 0],
            [40, 0],
            [40, 20],
          ],
          type: 'polyline',
        },
      ],
      0,
      'XZ',
    ),
    extrude('wedge', {
      distance: 40,
      isSymmetric: true,
      sketchId: 'wedge sketch',
    }),
  ];

  const pickFace = async (
    features: Feature[],
    normal: Point3,
  ): Promise<FaceRef> => {
    const { bodies } = await rebuild(features);
    const refs = bodies.flatMap((body) =>
      body.faces.flatMap(
        (_, index) =>
          createFaceRef({ bodyId: body.id, index, kind: 'face' }, bodies) ?? [],
      ),
    );
    return refs.find((ref) =>
      ref.normal.every((value, axis) => Math.abs(value - normal[axis]) < 1e-6),
    )!;
  };

  const pickEnd = async (features: Feature[], normal: Point3) => ({
    offset: 0,
    ref: {
      ...(await pickFace(features, normal)),
      kind: 'face',
    } as const,
  });

  const pickCorner = async (
    features: Feature[],
    point: Point3,
  ): Promise<CornerRef> =>
    createCornerRef(point, (await rebuild(features)).bodies)!;

  const pickAxis = async (
    features: Feature[],
    kind: 'edge' | 'face',
    center?: Point3,
  ): Promise<SeatRef> => {
    const { bodies } = await rebuild(features);

    return bodies
      .flatMap((body) =>
        body[kind === 'edge' ? 'edges' : 'faces'].flatMap(
          (_, index) =>
            createAxisRef({ bodyId: body.id, index, kind }, bodies) ?? [],
        ),
      )
      .find(
        (ref) =>
          !center ||
          ref.center.every(
            (value, axis) => Math.abs(value - center[axis]) < 1e-6,
          ),
      )!;
  };

  /** Square of 100 mm² above the origin. */
  const profile = createSketch('profile', [createRectangle(10, 10)], 30);

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  describe('extrusion up to something', () => {
    it('stops at a parallel face, wherever it moves', async () => {
      const end = await pickEnd(createPlate(), [0, 0, 1]);
      const getVolume = async (height: number, offset: number) =>
        (
          await rebuild([
            ...createPlate(height),
            profile,
            extrude('part', { end: { ...end, offset } }),
          ])
        ).getVolume('part');

      expect(await getVolume(10, 0)).toBeCloseTo(100 * 20, 3);
      expect(await getVolume(10, 2)).toBeCloseTo(100 * 22, 3);
      expect(await getVolume(10, -5)).toBeCloseTo(100 * 15, 3);
      expect(await getVolume(15, 0)).toBeCloseTo(100 * 15, 3);
      // On the other side of the profile
      expect(await getVolume(50, 2)).toBeCloseTo(100 * 22, 3);
    });

    it('stops at a slanted face, even further than its edges', async () => {
      const wedge = createWedge();
      const end = await pickEnd(wedge, [
        -1 / Math.sqrt(5),
        0,
        2 / Math.sqrt(5),
      ]);
      const getVolume = async (x: number, options: Options<'extrude'>) =>
        (
          await rebuild([
            ...wedge,
            createSketch('profile', [createRectangle(10, 10, x)], 50),
            extrude('part', { end, ...options }),
          ])
        ).getVolume('part');

      expect(await getVolume(20, {})).toBeCloseTo(100 * (50 - 10), 3);
      // Two millimetres away from the face are more along the extrusion
      expect(await getVolume(20, { end: { ...end, offset: 2 } })).toBeCloseTo(
        100 * (50 - 10 + Math.sqrt(5)),
        3,
      );
      expect(await getVolume(60, {})).toBeCloseTo(100 * (50 - 30), 3);
      expect(
        await getVolume(20, {
          otherSide: { distance: 5, throughAll: false },
        }),
      ).toBeCloseTo(100 * (50 - 10 + 5), 3);
    });

    it('goes further than a slanted face from above too', async () => {
      const wedge = createWedge();
      const block: Feature[] = [
        createSketch('block sketch', [createRectangle(10, 10, 20)], 50),
        extrude('block', { sketchId: 'block sketch' }),
      ];
      const end = await pickEnd(wedge, [
        -1 / Math.sqrt(5),
        0,
        2 / Math.sqrt(5),
      ]);
      const { getVolume } = await rebuild([
        ...wedge,
        ...block,
        extrude('part', {
          end: { ...end, offset: 2 },
          // Looks down, unlike the slope
          face: await pickFace(block, [0, 0, -1]),
          sketchId: '',
        }),
      ]);

      expect(getVolume('part')).toBeCloseTo(100 * (40 + Math.sqrt(5)), 3);
    });

    it('goes from a slanted face to one that shares its edge', async () => {
      const wedge = createWedge();
      const { errors, getVolume } = await rebuild([
        ...wedge,
        extrude('part', {
          end: await pickEnd(wedge, [0, 0, -1]),
          face: await pickFace(wedge, [-1 / Math.sqrt(5), 0, 2 / Math.sqrt(5)]),
          sketchId: '',
        }),
      ]);

      expect(errors).toEqual([]);
      // Triangle whose sides are the slope and the half of it
      expect(getVolume('part')).toBeCloseTo(((40 ** 2 + 20 ** 2) / 4) * 40, 2);
    });

    it('stops at a corner', async () => {
      const ref = await pickCorner(createPlate(), [20, 10, 10]);
      const getVolume = async (height: number, offset: number) =>
        (
          await rebuild([
            ...createPlate(height),
            profile,
            extrude('part', { end: { offset, ref } }),
          ])
        ).getVolume('part');

      expect(await getVolume(10, 0)).toBeCloseTo(100 * 20, 3);
      expect(await getVolume(10, 1)).toBeCloseTo(100 * 21, 3);
      expect(await getVolume(25, 0)).toBeCloseTo(100 * 5, 3);
    });

    it('stops at a round face that covers the profile', async () => {
      const cylinder: Feature[] = [
        createSketch(
          'circle',
          [{ diameter: 20, type: 'circle', x: 0, y: 0 }],
          0,
          'XZ',
        ),
        extrude('cylinder', {
          distance: 40,
          isSymmetric: true,
          sketchId: 'circle',
        }),
      ];
      const { center, index } = await pickAxis(cylinder, 'face');
      const extrudeTo = async (width: number, offset = 0) =>
        rebuild([
          ...cylinder,
          createSketch('profile', [createRectangle(width, 10)], 30),
          extrude('part', {
            end: {
              offset,
              ref: {
                bodyId: 'cylinder',
                center,
                count: 3,
                index,
                kind: 'face',
              },
            },
          }),
        ]);
      const roundArea = 5 * Math.sqrt(75) + 100 * Math.asin(0.5);

      expect((await extrudeTo(10)).getVolume('part')).toBeCloseTo(
        10 * (300 - roundArea),
        2,
      );
      expect((await extrudeTo(30)).errors).toEqual([
        'A curved face must be larger than the profile to stop it.',
      ]);
      expect((await extrudeTo(10, 1)).errors).toEqual([
        'The offset needs a flat face or a corner.',
      ]);
    });

    it('refuses a face it never reaches or that crosses the profile', async () => {
      const wedge = createWedge();
      const getErrors = async (normal: Point3, offset: number) =>
        (
          await rebuild([
            ...wedge,
            createSketch('profile', [createRectangle(10, 10, 20)], offset),
            extrude('part', { end: await pickEnd(wedge, normal) }),
          ])
        ).errors;

      expect(await getErrors([1, 0, 0], 30)).toEqual([
        'It never reaches the face where it should stop.',
      ]);
      expect(
        await getErrors([-1 / Math.sqrt(5), 0, 2 / Math.sqrt(5)], 10),
      ).toEqual([
        'The face where it stops must be in front of the whole profile.',
      ]);
    });

    it('waits for what is not picked yet', async () => {
      const { errors, ids } = await rebuild([
        ...createPlate(),
        profile,
        extrude('part', { end: { offset: 0 } }),
        extrude('part 2', { start: { from: 'face', offset: 0 } }),
      ]);

      expect(errors).toEqual([]);
      expect(ids).toEqual(['plate']);
    });
  });

  describe('extrusion from somewhere else', () => {
    const getBounds = async (options: Options<'extrude'>) =>
      (
        await rebuild([...createPlate(), profile, extrude('part', options)])
      ).getBounds('part');

    it('starts from a parallel face', async () => {
      const face = await pickFace(createPlate(), [0, 0, 1]);

      expect(
        await getBounds({ start: { face, from: 'face', offset: 0 } }),
      ).toEqual([
        [-5, -5, 10],
        [5, 5, 20],
      ]);
      expect(
        await getBounds({
          distance: -3,
          start: { face, from: 'face', offset: 2 },
        }),
      ).toEqual([
        [-5, -5, 9],
        [5, 5, 12],
      ]);
    });

    it('starts at a distance from the profile', async () => {
      expect(
        await getBounds({ start: { from: 'profile', offset: -5 } }),
      ).toEqual([
        [-5, -5, 25],
        [5, 5, 35],
      ]);
    });

    it('refuses a face that is not parallel', async () => {
      const face = await pickFace(createPlate(), [1, 0, 0]);
      const { errors } = await rebuild([
        ...createPlate(),
        profile,
        extrude('part', { start: { face, from: 'face', offset: 0 } }),
      ]);

      expect(errors).toEqual([
        'The face where it starts must be parallel to the profile.',
      ]);
    });
  });

  describe('extrusion on both sides', () => {
    it('has a distance on each side', async () => {
      const getHeights = async (options: Options<'extrude'>) => {
        const [[, , min], [, , max]] = (
          await rebuild([...createPlate(), profile, extrude('part', options)])
        ).getBounds('part');

        return [min, max];
      };
      const otherSide: ExtrusionExtent = { distance: 3, throughAll: false };

      expect(await getHeights({ distance: 5, otherSide })).toEqual([27, 35]);
      expect(await getHeights({ distance: -5, otherSide })).toEqual([25, 33]);
      expect(await getHeights({ distance: 5, isSymmetric: true })).toEqual([
        27.5, 32.5,
      ]);
      expect(
        await getHeights({
          distance: 5,
          otherSide: {
            ...otherSide,
            end: await pickEnd(createPlate(), [0, 0, 1]),
          },
        }),
      ).toEqual([10, 35]);
    });

    it('goes through everything on both sides', async () => {
      const cut = async (options: Options<'extrude'>) =>
        (
          await rebuild([
            ...createPlate(),
            createSketch('profile', [createRectangle(10, 10)], 5),
            extrude('hole', {
              operation: 'cut',
              targetId: 'plate',
              throughAll: true,
              ...options,
            }),
          ])
        ).getVolume('plate');

      expect(await cut({})).toBeCloseTo(8000 - 500, 3);
      expect(await cut({ isSymmetric: true })).toBeCloseTo(8000 - 1000, 3);
      expect(
        await cut({ otherSide: { distance: 1, throughAll: true } }),
      ).toBeCloseTo(8000 - 1000, 3);
      expect(
        await cut({ otherSide: { distance: 1, throughAll: false } }),
      ).toBeCloseTo(8000 - 600, 3);
    });
  });

  describe('several bodies', () => {
    /** The second one is on the right of the first one, both are 8000 mm³. */
    const plates: Feature[] = [
      ...createPlate(),
      createSketch('other sketch', [createRectangle(40, 20, 50)]),
      extrude('other', { sketchId: 'other sketch' }),
    ];
    const targets = { otherTargetIds: ['other'], targetId: 'plate' };
    /** Goes from the middle of the first one to the middle of the other one. */
    const bar = createSketch('profile', [createRectangle(50, 10, 25)]);

    it('cuts, intersects or joins all of them', async () => {
      const apply = (operation: 'cut' | 'intersect' | 'join') =>
        rebuild([
          ...plates,
          bar,
          extrude('part', { ...targets, distance: 5, operation }),
        ]);
      const cut = await apply('cut');
      const intersection = await apply('intersect');
      const union = await apply('join');

      expect(cut.getVolume('plate')).toBeCloseTo(8000 - 1000, 3);
      expect(cut.getVolume('other')).toBeCloseTo(8000 - 1000, 3);
      expect(intersection.getVolume('plate')).toBeCloseTo(1000, 3);
      expect(intersection.getVolume('other')).toBeCloseTo(1000, 3);
      expect(union.ids).toEqual(['plate']);
      expect(union.getVolume('plate')).toBeCloseTo(16_000 + 500, 3);
    });

    it('needs a cut to touch one of them at least', async () => {
      const cut = (x: number) =>
        rebuild([
          ...plates,
          createSketch('profile', [createRectangle(10, 10, x)]),
          extrude('hole', { ...targets, operation: 'cut' }),
        ]);
      const { errors, getVolume } = await cut(0);

      expect(errors).toEqual([]);
      expect(getVolume('plate')).toBeCloseTo(7000, 3);
      expect(getVolume('other')).toBeCloseTo(8000, 3);
      expect((await cut(200)).errors).toEqual([
        'The cut does not touch the body. Check its direction.',
      ]);
    });

    it('repeats the feature on all of them, unless one moved', async () => {
      const hole: Feature[] = [
        createSketch('profile', [createRectangle(50, 2, 25, -5)]),
        extrude('hole', { ...targets, operation: 'cut' }),
      ];
      const row: Feature = {
        angle: 360,
        axis: 'Y',
        count: 3,
        id: 'row',
        layout: 'row',
        name: 'row',
        operation: 'join',
        source: { id: 'hole', kind: 'feature' },
        spacing: 5,
        type: 'pattern',
      };
      const { getVolume } = await rebuild([...plates, ...hole, row]);

      // Each hole takes 20 x 2 x 10 mm out of each body
      expect(getVolume('plate')).toBeCloseTo(8000 - 3 * 400, 3);
      expect(getVolume('other')).toBeCloseTo(8000 - 3 * 400, 3);

      // The rounded edges of the second one are repeated with it
      const { bodies } = await rebuild([...plates, ...hole]);
      const other = bodies.find(({ id }) => id === 'other')!;
      const index = other.edges.findIndex(
        ({ center: [, y, z] }) => Math.abs(y + 6) < 1e-6 && z === 10,
      );
      const chamfer: Feature = {
        edges: createEdgeRefs(
          [{ bodyId: 'other', index, kind: 'edge' }],
          [other],
        ),
        id: 'chamfer',
        name: 'chamfer',
        size: 0.5,
        type: 'chamfer',
      };
      const chamfered = await rebuild([...plates, ...hole, chamfer, row]);

      expect(chamfered.errors).toEqual([]);
      expect(chamfered.getVolume('plate')).toBeCloseTo(8000 - 3 * 400, 3);
      expect(chamfered.getVolume('other')).toBeCloseTo(
        8000 - 3 * (400 + (20 * 0.5 ** 2) / 2),
        3,
      );

      const move: Feature = {
        bodyId: 'other',
        id: 'move',
        name: 'move',
        rotationX: 0,
        rotationY: 0,
        rotationZ: 0,
        type: 'move',
        x: 0,
        y: 0,
        z: 50,
      };
      expect((await rebuild([...plates, ...hole, move, row])).errors).toEqual([
        'The feature it repeats changes several bodies, and one of them moved since.',
      ]);
    });
  });

  it('extrudes several sketches the way of the first one', async () => {
    const plate = createPlate();
    const bottom = await pickFace(plate, [0, 0, -1]);
    const { getBounds, getVolume } = await rebuild([
      ...plate,
      createSketch('profile', [createRectangle(10, 10)]),
      // Seen from below, and it covers a half of the first one
      createSketch('reversed', [createRectangle(10, 10, 5)], 0, bottom),
      extrude('part', { otherProfiles: [{ sketchId: 'reversed' }] }),
    ]);

    expect(getBounds('part').map(([, , z]) => z)).toEqual([0, 10]);
    expect(getVolume('part')).toBeCloseTo(1500, 3);
  });

  it('refuses sketches that are not parallel', async () => {
    const { errors } = await rebuild([
      profile,
      createSketch('other', [createRectangle(10, 10)], 0, 'XZ'),
      extrude('part', { otherProfiles: [{ sketchId: 'other' }] }),
    ]);

    expect(errors).toEqual(['The sketches must be parallel to each other.']);
  });

  describe('revolution', () => {
    const quarter = (area: number, radius: number) =>
      (area * radius * Math.PI) / 2;

    it('turns a face around one of its edges, the way it faces', async () => {
      const plate = createPlate();
      const face = await pickFace(plate, [0, 0, 1]);
      const axis = await pickAxis(plate, 'edge', [20, 0, 10]);
      const turn = (options: Options<'revolve'>) =>
        rebuild([
          ...plate,
          revolve('part', { axis, face, sketchId: '', ...options }),
        ]);
      const { getBounds, getVolume } = await turn({});

      expect(getVolume('part')).toBeCloseTo(quarter(40 * 20, 20), 2);
      expect(getBounds('part')[0]).toEqual([-20, -10, 10]);
      expect(getBounds('part')[1]).toEqual([20, 10, 50]);

      const opposite = await turn({
        axis: await pickAxis(plate, 'edge', [-20, 0, 10]),
      });
      expect(opposite.getBounds('part')[0]).toEqual([-20, -10, 10]);
      expect(opposite.getBounds('part')[1]).toEqual([20, 10, 50]);

      const flipped = await turn({ isFlipped: true });
      const negative = await turn({ angle: -90 });
      const symmetric = await turn({ angle: 60, isSymmetric: true });

      expect(flipped.getBounds('part')[0]).toEqual([-20, -10, -30]);
      expect(flipped.getBounds('part')[1]).toEqual([20, 10, 10]);
      expect(negative.getBounds('part')).toEqual(flipped.getBounds('part'));
      expect(negative.getVolume('part')).toBeCloseTo(
        flipped.getVolume('part'),
        2,
      );
      // Half of a turn of 60 degrees on each side
      expect(symmetric.getBounds('part')[0][2]).toBe(-10);
      expect(symmetric.getBounds('part')[1][2]).toBe(30);
    });

    it('projects the axis on the profile, whatever its direction', async () => {
      const turn = async (y: number) =>
        rebuild([
          { ...profile, shapes: [createRectangle(10, 10, 15)] } as Feature,
          createSketch('lines', [
            {
              points: [
                [0, y],
                [0, -y],
              ],
              type: 'line',
            },
          ]),
          revolve('part', {
            axis: { index: 0, kind: 'edge', shape: 0, sketchId: 'lines' },
          }),
        ]);

      for (const y of [20, -20]) {
        const { errors, getBounds, getVolume } = await turn(y);

        expect(errors).toEqual([]);
        expect(getVolume('part')).toBeCloseTo(quarter(100, 15), 2);
        expect(getBounds('part')[0]).toEqual([0, -5, 30]);
        expect(getBounds('part')[1]).toEqual([20, 5, 50]);
      }
    });

    it('turns around a round face, unless it goes through the profile', async () => {
      const cylinder: Feature = {
        diameter: 6,
        height: 10,
        id: 'cylinder',
        name: 'cylinder',
        operation: 'new',
        targetId: '',
        type: 'cylinder',
        x: 0,
        y: 0,
        z: 0,
      };
      const axis = await pickAxis([cylinder], 'face');
      const turn = (plane: 'XY' | 'XZ') =>
        rebuild([
          cylinder,
          createSketch('profile', [createRectangle(10, 10, 15)], 0, plane),
          revolve('part', { angle: 360, axis }),
        ]);

      expect((await turn('XZ')).getVolume('part')).toBeCloseTo(
        4 * quarter(100, 15),
        2,
      );
      expect((await turn('XY')).errors).toEqual([
        'The axis must not go straight through the profile.',
      ]);
    });

    it('keeps the direction of the axis of its own sketch', async () => {
      const turn = async (options: Options<'revolve'>) =>
        (
          await rebuild([
            { ...profile, shapes: [createRectangle(10, 10, 15)] } as Feature,
            revolve('part', { axis: 'vertical', ...options }),
          ])
        ).getBounds('part')[0][2];

      expect(await turn({})).toBe(10);
      expect(await turn({ isFlipped: true })).toBe(30);
    });

    it('turns several sketches together', async () => {
      const { getVolume } = await rebuild([
        { ...profile, shapes: [createRectangle(10, 10, 15)] } as Feature,
        createSketch('other', [createRectangle(10, 10, 35)], 30),
        revolve('part', {
          axis: 'vertical',
          otherProfiles: [{ sketchId: 'other' }],
        }),
      ]);

      expect(getVolume('part')).toBeCloseTo(
        quarter(100, 15) + quarter(100, 35),
        2,
      );
    });
  });
});
