import { describe, expect, it, vi } from 'vitest';

import { type Feature, type FeatureOf } from '../../types/Feature';
import { rebuildTimeline } from './rebuildTimeline';

describe('rebuildTimeline', () => {
  /** The state is the list of the applied sizes, and negative ones fail. */
  const apply = vi.fn<(state: number[], feature: Feature) => Promise<number[]>>(
    async (state, feature) => {
      const { size } = feature as FeatureOf<'chamfer' | 'fillet'>;

      if (size < 0) {
        throw new Error(`Invalid size ${size}`);
      }
      return Promise.resolve([...state, size]);
    },
  );

  const createFeature = (id: string, size: number): Feature => ({
    edges: [],
    id,
    name: id,
    size,
    type: 'fillet',
  });

  const rebuild = async (
    features: Feature[],
    previousSteps: Awaited<ReturnType<typeof rebuildTimeline<number[]>>> = [],
  ) => {
    apply.mockClear();
    return rebuildTimeline(features, previousSteps, [], apply, String);
  };

  const a = createFeature('a', 1);
  const b = createFeature('b', 2);
  const c = createFeature('c', 3);

  it('applies the features in order', async () => {
    const steps = await rebuild([a, b, c]);

    expect(steps.map(({ state }) => state)).toEqual([[1], [1, 2], [1, 2, 3]]);
  });

  it('only applies again from the first changed feature', async () => {
    const steps = await rebuild([a, b, c]);
    // The features are copied each time they are sent to the worker
    const newSteps = await rebuild(
      structuredClone([a, createFeature('b', 5), c]),
      steps,
    );

    expect(apply).toHaveBeenCalledTimes(2);
    expect(newSteps[0]).toBe(steps[0]);
    expect(newSteps.at(-1)?.state).toEqual([1, 5, 3]);
  });

  it('does not apply again a renamed or painted feature', async () => {
    const steps = await rebuild([a, b]);

    await rebuild(
      [
        {
          ...a,
          bodyLooks: { a: { material: 'steel' } },
          bodyNames: { a: 'Lid' },
          name: 'Rounding',
        },
        b,
      ],
      steps,
    );
    expect(apply).not.toHaveBeenCalled();
  });

  it('drops the steps of the removed features', async () => {
    const steps = await rebuild([a, b, c]);

    expect(await rebuild([a], steps)).toEqual([steps[0]]);
    expect(await rebuild([], steps)).toEqual([]);
    expect(apply).not.toHaveBeenCalled();
  });

  it('flags a failing feature and applies the next ones', async () => {
    const steps = await rebuild([a, createFeature('b', -1), c]);

    expect(steps.map(({ error }) => error)).toEqual([
      undefined,
      'Error: Invalid size -1',
      undefined,
    ]);
    expect(steps.at(-1)?.state).toEqual([1, 3]);
  });

  it('skips the suppressed features', async () => {
    const steps = await rebuild([a, { ...b, suppressed: true }, c]);

    expect(steps.at(-1)?.state).toEqual([1, 3]);
  });
});
