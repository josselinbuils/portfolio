import { measureVolume, setOC, type Shape3D } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  type Feature,
  type FeatureOf,
  type HoleKind,
  type Point2,
} from '../../../types/Feature';
import { type Body } from '../../../types/Model';
import { findHoles } from '../../../utils/screwPlan/findHoles';
import {
  findScrewHole,
  toggleScrewHole,
} from '../../../utils/screwPlan/planScrews';
import { createFaceRef } from '../../../utils/topologyRefs';
import { applyFeature, INITIAL_STATE, type KernelState } from '../applyFeature';
import { cleanUpTimeline } from '../cleanUp/cleanUpTimeline';
import { meshShape } from '../meshShape';
import { rebuildTimeline } from '../rebuildTimeline';
import { combineShapes, isValid } from '../runBoolean';

describe('createScrews', () => {
  const CORNERS: Point2[] = [
    [-20, -10],
    [20, -10],
    [20, 10],
    [-20, 10],
  ];
  const INSERTS = { depth: 6.7, throughAll: false };
  const newScrew: FeatureOf<'screw'> = {
    hasWasher: false,
    holes: [],
    id: 'screw',
    ignoredIds: [],
    isAll: true,
    isFlipped: false,
    name: 'Screw',
    type: 'screw',
  };

  const createPlate = (id: string, z: number, height: number): Feature => ({
    depth: 40,
    height,
    id,
    name: id,
    operation: 'new',
    targetId: '',
    type: 'box',
    width: 60,
    x: 0,
    y: 0,
    z,
  });

  const createCut = (id: string, diameter: number, x = 0): Feature => ({
    diameter,
    height: 40,
    id,
    name: id,
    operation: 'cut',
    targetId: 'box',
    type: 'cylinder',
    x,
    y: 0,
    z: -10,
  });

  const getBodies = ({ bodies }: KernelState): Body[] =>
    [...bodies].map(([id, shape]) => ({ ...meshShape(shape), id }));

  const getNames = ({ importedLabels }: KernelState) =>
    Object.values(importedLabels.get('screw')!.bodyNames!);

  const getOverlap = (first: Shape3D, second: Shape3D) =>
    measureVolume(
      combineShapes(first, second, 'intersect', { simplify: false }),
    );

  async function run(features: Feature[]): Promise<KernelState> {
    const steps = await rebuildTimeline(
      features,
      [],
      INITIAL_STATE,
      applyFeature,
      String,
    );
    expect(steps.flatMap(({ error }) => error ?? [])).toEqual([]);

    return steps.at(-1)!.state;
  }

  /** Makes holes in the top of a plate, or under it. */
  async function drill(
    features: Feature[],
    bodyId: string,
    kind: HoleKind,
    {
      side = 1,
      ...change
    }: Partial<FeatureOf<'hole'>> & { side?: number } = {},
  ): Promise<Feature[]> {
    const bodies = getBodies(await run(features));
    const index = bodies
      .find(({ id }) => id === bodyId)!
      .faces.findIndex(({ normal }) => normal?.[2] === side);
    const face = createFaceRef({ bodyId, index, kind: 'face' }, bodies)!;

    return [
      ...features,
      {
        depth: 10,
        holes: CORNERS.map((point) => ({ face, point })),
        id: `${bodyId} holes`,
        kind,
        name: 'Holes',
        play: 0.4,
        screw: 'M3',
        throughAll: true,
        type: 'hole',
        ...change,
      },
    ];
  }

  /** Clicks the hole of a body that has a diameter. */
  function click(
    state: KernelState,
    bodyId: string,
    diameter: number,
    screw = newScrew,
    position = 0,
  ): FeatureOf<'screw'> {
    const bodies = getBodies(state);
    const holes = findHoles(bodies.find(({ id }) => id === bodyId)!).filter(
      ({ radius }) => Math.abs(2 * radius - diameter) < 0.01,
    );
    return toggleScrewHole(
      screw,
      { bodyId, index: holes[position].faces[0], kind: 'face' },
      bodies,
      [],
      state.screws.get('screw')?.screws,
    )!;
  }

  const boxAndLid = [createPlate('box', 0, 12), createPlate('lid', 12, 5)];

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each([
    {
      box: { kind: 'plain' },
      lid: 'plain',
      names: ['ISO 4762 M3 × 20', 'ISO 4032 M3'],
      top: 20,
    },
    {
      box: { kind: 'nut', side: -1 },
      lid: 'counterbore',
      names: ['ISO 4762 M3 × 16', 'ISO 4032 M3'],
      top: 16.6,
    },
    {
      box: { ...INSERTS, kind: 'insert' },
      lid: 'countersunk',
      names: ['ISO 10642 M3 × 10', 'Insert M3 × 5.7'],
      top: 16.8,
    },
    {
      box: { ...INSERTS, kind: 'insert' },
      lid: 'counterbore',
      names: ['ISO 4762 M3 × 8', 'Insert M3 × 5.7'],
      top: 16.6,
    },
  ] as const)(
    'fits $names in a box and its lid, without any overlap',
    async ({ box: { kind, ...change }, lid, names, top }) => {
      const features = await drill(
        await drill(boxAndLid, 'lid', lid),
        'box',
        kind,
        change,
      );
      const state = await run(features);
      const result = await run([...features, click(state, 'lid', 3.4)]);

      expect(getNames(result)).toEqual([
        ...names,
        ...[2, 3, 4].flatMap((count) =>
          names.map((name) => `${name} (${count})`),
        ),
      ]);
      // The same ones from the box
      const other = await applyFeature(
        state,
        click(state, 'box', kind === 'insert' ? 4 : 3.4),
      );
      expect(getNames(other)).toEqual(getNames(result));

      const parts = [...result.bodies].filter(([id]) => id.startsWith('screw'));
      const solids = [...result.bodies.values()];

      expect(parts.every(([, solid]) => isValid(solid))).toBe(true);
      expect(result.bodies.get('screw')!.boundingBox.bounds[1][2]).toBeCloseTo(
        top,
        1,
      );
      parts
        .slice(0, 2)
        .forEach(([, part]) =>
          solids
            .filter((solid) => solid !== part)
            .forEach((solid) =>
              expect(getOverlap(part, solid)).toBeLessThan(1e-3),
            ),
        );
    },
    30_000,
  );

  it('holds in a printed hole, which only its thread goes in', async () => {
    const features = await drill(
      await drill(boxAndLid, 'lid', 'plain'),
      'box',
      'plain',
      { depth: 8, play: 0, screw: 'M2.5', throughAll: false },
    );
    const state = await run(features);
    const { bodies, screws } = await applyFeature(
      state,
      click(state, 'box', 2.5),
    );
    const { canHaveNut, length, thread } = screws.get('screw')!;

    expect({ canHaveNut, length, thread }).toEqual({
      canHaveNut: false,
      length: 12,
      thread: 'M3',
    });
    // A tube between the two diameters, less the turned end of the screw
    const tube = (Math.PI / 4) * (3 ** 2 - 2.5 ** 2) * 7;
    const overlap = getOverlap(bodies.get('screw')!, bodies.get('box')!);

    expect(overlap).toBeLessThan(tube);
    expect(overlap).toBeGreaterThan(0.9 * tube);
  });

  it('follows the thickness of the lid, except with a chosen length', async () => {
    const thicker = [createPlate('box', 0, 12), createPlate('lid', 12, 10)];
    const getLength = async (length?: number) => {
      const features = await drill(
        await drill(boxAndLid, 'lid', 'plain'),
        'box',
        'plain',
      );
      const screw = { ...click(await run(features), 'lid', 3.4), length };
      const { screws } = await run([
        ...thicker,
        ...features.slice(boxAndLid.length),
        screw,
      ]);
      return screws.get('screw')!;
    };

    expect(await getLength()).toMatchObject({ length: 25, proposedLength: 25 });
    expect(await getLength(20)).toMatchObject({
      length: 20,
      proposedLength: 25,
      warning: 'The screw is too short: it does not go through the nut.',
    });
  });

  it('tells when the screw touches the bottom, or when nothing holds it', async () => {
    const state = await run(
      await drill(await drill(boxAndLid, 'lid', 'plain'), 'box', 'insert', {
        ...INSERTS,
      }),
    );
    const screw = click(state, 'lid', 3.4);
    const getWarning = async (change: Partial<FeatureOf<'screw'>>) =>
      (await applyFeature(state, { ...screw, ...change })).screws.get('screw')!
        .warning;

    expect(await getWarning({})).toBeUndefined();
    expect(await getWarning({ length: 16 })).toContain('touches the bottom');
    expect(await getWarning({ length: 5 })).toContain('only 0.0 mm of it');
    expect(await getWarning({ hasInsert: false })).toContain('too large');
  });

  it('adds and removes holes, and starts over with another size', async () => {
    const features = await drill(boxAndLid, 'lid', 'plain');
    const state = await run([...features, createCut('large', 6.6)]);
    const all = click(state, 'lid', 3.4);
    const put = async (screw: FeatureOf<'screw'>) => {
      const result = await applyFeature(state, screw);
      return {
        count: result.screws.get('screw')!.screws.length,
        // As they are before the step
        state: { ...result, bodies: state.bodies },
      };
    };
    const { count, state: withAll } = await put(all);

    expect(count).toBe(4);
    expect((await put({ ...all, isAll: false })).count).toBe(1);

    const three = click(withAll, 'lid', 3.4, all, 2);
    const { count: otherCount, state: withThree } = await put(three);

    expect(three.isAll).toBe(false);
    expect(otherCount).toBe(3);
    expect((await put(click(withThree, 'lid', 3.4, three, 2))).count).toBe(4);
    expect(
      click(withThree, 'box', 6.6, { ...three, length: 30 }),
    ).toMatchObject({
      holes: [{ bodyId: 'box' }],
      isAll: true,
      length: undefined,
    });
  });

  it('finds a hole by its edge, its opening and the place for the head', async () => {
    const [lid] = getBodies(
      await run(await drill([createPlate('lid', 0, 5)], 'lid', 'counterbore')),
    );
    const [hole] = findHoles(lid).filter(({ radius }) => radius < 2);
    const [x, y] = hole.origin;
    const isAt = (center: number[]) =>
      Math.hypot(center[0] - x, center[1] - y) < 4;
    const found = { bodyId: 'lid', index: hole.faces[0], kind: 'face' };

    const faces = [...lid.faces.keys()].filter((index) =>
      isAt(lid.faces[index].center),
    );

    // The wall of the hole, then the place for the head
    expect(faces).toHaveLength(3);
    faces.forEach((index) =>
      expect(
        findScrewHole({ bodyId: 'lid', index, kind: 'face' }, [lid]),
      ).toEqual(found),
    );
    const edge = lid.edges.findIndex(({ center }) => isAt(center));

    expect(
      findScrewHole({ bodyId: 'lid', index: edge, kind: 'edge' }, [lid]),
    ).toEqual(found);

    const look = (length: number) =>
      findScrewHole(undefined, [lid], {
        direction: [0, 0, -1],
        length,
        origin: [x + 1, y, 100],
      });
    expect(look(Infinity)).toEqual(found);
    // Something else is in front of it
    expect(look(50)).toBeUndefined();
  });

  it('tells why there is no screw', async () => {
    const put = async (diameter: number, change = {}) => {
      const state = await run([
        createPlate('box', 0, 4),
        createCut('cut', diameter),
      ]);
      return applyFeature(state, {
        ...click(state, 'box', diameter),
        ...change,
      });
    };

    await expect(put(12.4)).rejects.toThrow(
      'No screw from M2 to M8 goes in this hole of 12.4 mm.',
    );
    await expect(put(3.4, { thread: 'M5' })).rejects.toThrow(
      'An M5 screw does not go in this hole of 3.4 mm.',
    );
  });

  it('does not take a slot for a hole', async () => {
    const state = await run([
      createPlate('box', 0, 4),
      createCut('start', 4, -3),
      createCut('end', 4, 3),
      {
        ...createPlate('slot', -5, 20),
        depth: 4,
        operation: 'cut',
        targetId: 'box',
        width: 6,
      } as Feature,
    ]);
    expect(findHoles(getBodies(state)[0])).toEqual([]);
  });

  it('is kept by the clean-up', async () => {
    const features = await drill(boxAndLid, 'lid', 'plain');
    const screw = click(await run(features), 'lid', 3.4);
    const steps = await rebuildTimeline(
      [...features, screw],
      [],
      INITIAL_STATE,
      applyFeature,
      String,
    );
    const cleanSteps = await cleanUpTimeline(steps);

    expect([...cleanSteps.at(-1)!.state.bodies.keys()]).toEqual([
      ...steps.at(-1)!.state.bodies.keys(),
    ]);
  });
});
