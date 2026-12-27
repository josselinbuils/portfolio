import { setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { applyFeature, INITIAL_STATE } from '../kernel/helpers/applyFeature';
import { rebuildTimeline } from '../kernel/helpers/rebuildTimeline';
import { SAMPLES } from './samples';

describe('samples', () => {
  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each(SAMPLES)('builds $name', async ({ load, picture }) => {
    const { features } = await load();
    const steps = await rebuildTimeline(
      features,
      [],
      INITIAL_STATE,
      applyFeature,
      String,
    );

    expect(picture).toBeTruthy();
    expect(steps.flatMap(({ error }) => error ?? [])).toEqual([]);
    expect(steps.at(-1)?.state.bodies.size).toBeGreaterThan(0);
  });
});
