import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Dataset } from '@/apps/DICOMViewer/models/Dataset';

import {
  acquireSharedResources,
  releaseSharedResources,
} from './sharedResources';

describe('sharedResources', () => {
  const destroy = vi.fn<() => void>();
  const requestDevice = vi.fn<() => Promise<object>>(async () =>
    Promise.resolve({ destroy }),
  );

  function createDataset(): Dataset {
    return new Dataset({ frames: [], voxelSpacing: [1, 1, 1] });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('navigator', {
      gpu: { requestAdapter: async () => Promise.resolve({ requestDevice }) },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shares a device until its last use', async () => {
    const dataset = createDataset();
    const [first, second] = await Promise.all([
      acquireSharedResources(dataset),
      acquireSharedResources(dataset),
    ]);

    expect(second).toBe(first);
    expect(requestDevice).toHaveBeenCalledOnce();

    releaseSharedResources(dataset);
    await vi.runAllTimersAsync();
    expect(destroy).not.toHaveBeenCalled();

    releaseSharedResources(dataset);
    await vi.runAllTimersAsync();
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('keeps the device when a viewport replaces the last one', async () => {
    const dataset = createDataset();
    await acquireSharedResources(dataset);

    releaseSharedResources(dataset);
    await acquireSharedResources(dataset);
    await vi.runAllTimersAsync();

    expect(destroy).not.toHaveBeenCalled();
    expect(requestDevice).toHaveBeenCalledOnce();
  });

  it('uses a device per dataset', async () => {
    await acquireSharedResources(createDataset());
    await acquireSharedResources(createDataset());

    expect(requestDevice).toHaveBeenCalledTimes(2);
  });
});
