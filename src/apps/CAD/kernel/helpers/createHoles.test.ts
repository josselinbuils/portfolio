import { measureVolume, setOC, type Shape3D } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  type Feature,
  type FeatureOf,
  type Hole,
  type Point2,
} from '../../types/Feature';
import { type Body } from '../../types/Model';
import { createHole, getHoleTargets } from '../../utils/holes';
import { createFaceRef } from '../../utils/topologyRefs';
import { applyFeature, INITIAL_STATE } from './applyFeature';
import { cleanUpTimeline } from './cleanUp/cleanUpTimeline';
import { meshShape } from './meshShape';
import { rebuildTimeline } from './rebuildTimeline';
import { isValid } from './runBoolean';

describe('createHoles', () => {
  const box: FeatureOf<'box'> = {
    depth: 40,
    height: 10,
    id: 'box',
    name: 'Box',
    operation: 'new',
    targetId: '',
    type: 'box',
    width: 60,
    x: 0,
    y: 0,
    z: 0,
  };
  const snapping = { gridStep: 1, isOnCircles: true, tolerance: 0.5 };
  const sketch: FeatureOf<'sketch'> = {
    id: 'sketch',
    name: 'Sketch',
    offset: 10,
    plane: 'XY',
    shapes: [{ diameter: 4, type: 'circle', x: -7.3, y: 4.1 }],
    type: 'sketch',
  };

  const rebuild = async (features: Feature[]) =>
    rebuildTimeline(features, [], INITIAL_STATE, applyFeature, (error) =>
      error instanceof Error ? error.message : 'Kernel error',
    );

  async function getBody(features: Feature[], id = 'box'): Promise<Shape3D> {
    const steps = await rebuild(features);

    expect(steps.flatMap(({ error }) => error ?? [])).toEqual([]);

    return steps.at(-1)!.state.bodies.get(id)!;
  }

  function placeOnTop(shape: Shape3D, point: Point2): Hole {
    const body: Body = { ...meshShape(shape), id: 'box' };
    const index = body.faces.findIndex(
      ({ center, normal }) => normal?.[2] === 1 && center[2] === 10,
    );
    const face = createFaceRef({ bodyId: 'box', index, kind: 'face' }, [body])!;
    const plane = { normal: face.normal, origin: face.center };
    const sketches = [{ id: 'sketch', plane, shapes: sketch.shapes }];

    return createHole(
      getHoleTargets(face, body, sketches, 1.7),
      point,
      snapping,
    );
  }

  async function drill(
    points: Point2[],
    settings: Partial<FeatureOf<'hole'>> = {},
  ): Promise<FeatureOf<'hole'>> {
    const shape = await getBody([box]);

    return {
      depth: 6,
      holes: points.map((point) => placeOnTop(shape, point)),
      id: 'holes',
      kind: 'plain',
      name: 'Holes',
      play: 0.4,
      screw: 'M3',
      throughAll: true,
      type: 'hole',
      ...settings,
    };
  }

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each([
    ['plain', 'M3', Math.PI * 1.7 ** 2 * 10],
    ['plain', 'M4', Math.PI * 2.2 ** 2 * 10],
    [
      'countersunk',
      'M3',
      Math.PI * 1.7 ** 2 * 8.14 +
        ((Math.PI * 1.86) / 3) * (3.56 ** 2 + 3.56 * 1.7 + 1.7 ** 2),
    ],
    ['counterbore', 'M3', Math.PI * (1.7 ** 2 * 6.6 + 2.95 ** 2 * 3.4)],
    [
      'nut',
      'M3',
      Math.PI * 1.7 ** 2 * 7.2 + (Math.sqrt(3) / 2) * 5.9 ** 2 * 2.8,
    ],
    ['insert', 'M3', Math.PI * 2 ** 2 * 10],
  ] as const)('makes holes of kind %s for %s', async (kind, screw, volume) => {
    const holes = await drill(
      [
        [-20, -10],
        [20, 10],
      ],
      { kind, screw },
    );
    const body = await getBody([box, holes]);

    expect(isValid(body)).toBe(true);
    expect(24_000 - measureVolume(body)).toBeCloseTo(2 * volume, 3);
  });

  it('stops at a given depth, which must be larger than the head', async () => {
    const holes = await drill([[0, 0]], { throughAll: false });

    expect(24_000 - measureVolume(await getBody([box, holes]))).toBeCloseTo(
      Math.PI * 1.7 ** 2 * 6,
      3,
    );
    const steps = await rebuild([
      box,
      { ...holes, depth: 2, kind: 'counterbore' },
    ]);
    expect(steps[1].error).toContain('deeper than its head');
  });

  it('keeps the distances to the edges when the body changes', async () => {
    const holes = await drill([[25, 15]]);

    expect(holes.holes[0].sizes?.map(({ distance }) => distance)).toEqual([
      -5, -5,
    ]);
    // Twice as large, and somewhere else
    const body = await getBody([
      { ...box, depth: 80, height: 20, width: 120, x: 200 },
      holes,
    ]);
    const { center } = meshShape(body).faces.find(({ normal }) => !normal)!;

    expect(center[0]).toBeCloseTo(200 + 60 - 5, 3);
    expect(center[1]).toBeCloseTo(40 - 5, 3);
  });

  it('snaps to the circles of a sketch, and follows them', async () => {
    const holes = await drill([[-7, 4]]);
    const [{ point }] = holes.holes;

    expect(point).toEqual([-7.3, 4.1]);
    const moved: Feature = {
      ...sketch,
      shapes: [{ diameter: 4, type: 'circle', x: 12, y: 5 }],
    };
    const body = await getBody([box, moved, holes]);
    const { center } = meshShape(body).faces.find(({ normal }) => !normal)!;

    expect(center[0]).toBeCloseTo(12, 3);
    // Once the sketch is lost, it stays where it was
    const alone = await getBody([box, holes]);
    expect(
      meshShape(alone).faces.find(({ normal }) => !normal)!.center[0],
    ).toBeCloseTo(-7.3, 3);
  });

  it('refuses a hole that is out of its face', async () => {
    const holes = await drill([[0, 0]]);
    const [hole] = holes.holes;
    const steps = await rebuild([
      box,
      { ...holes, holes: [{ ...hole, point: [50, 0], sizes: undefined }] },
    ]);

    expect(steps[1].error).toContain('no longer on its face');
  });

  it('can be repeated, and merged by the clean-up', async () => {
    const [first, second] = [await drill([[-25, 0]]), await drill([[0, 0]])];
    const pattern: Feature = {
      angle: 360,
      axis: 'X',
      count: 3,
      id: 'pattern',
      layout: 'row',
      name: 'Pattern',
      operation: 'new',
      source: { id: 'holes', kind: 'feature' },
      spacing: 10,
      type: 'pattern',
    };
    expect(
      24_000 - measureVolume(await getBody([box, first, pattern])),
    ).toBeCloseTo(3 * Math.PI * 1.7 ** 2 * 10, 3);

    const steps = await cleanUpTimeline(
      await rebuild([box, first, { ...second, id: 'others' }]),
    );
    expect(steps.map(({ feature }) => feature.type)).toEqual(['box', 'hole']);
    expect((steps[1].feature as FeatureOf<'hole'>).holes).toHaveLength(2);
  });
});
