import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Dataset } from '@/apps/DICOMViewer/models/Dataset';

import {
  acquireSharedResources,
  onDeviceLost,
  onFailure,
  releaseSharedResources,
} from './sharedResources';

describe('sharedResources', () => {
  const destroy = vi.fn<() => void>();
  let loseDevice: (info: { message: string; reason: string }) => void;
  const requestDevice = vi.fn<() => Promise<object>>(async () => {
    const lost = new Promise((resolve) => {
      loseDevice = resolve;
    });
    return Promise.resolve({ destroy, lost });
  });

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

  it('stops the preparation of the 3D views with the device', async () => {
    const dataset = createDataset();
    const resources = await acquireSharedResources(dataset);
    const preparation = { destroy: vi.fn<() => void>() };
    Object.assign(resources, { preparation });

    releaseSharedResources(dataset);
    await vi.runAllTimersAsync();
    expect(preparation.destroy).toHaveBeenCalledOnce();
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

  it('gives another device when the first one is lost', async () => {
    const dataset = createDataset();
    const lostDatasets: Dataset[] = [];
    const unsubscribe = onDeviceLost.subscribe((lost) => {
      lostDatasets.push(lost);
    });
    vi.spyOn(console, 'error').mockReturnValue();

    const first = await acquireSharedResources(dataset);
    loseDevice({ message: 'reset', reason: 'unknown' });
    await vi.runAllTimersAsync();
    expect(lostDatasets).toEqual([dataset]);

    releaseSharedResources(dataset);
    expect(await acquireSharedResources(dataset)).not.toBe(first);

    releaseSharedResources(dataset);
    await vi.runAllTimersAsync();
    expect(destroy).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it('fails when the devices keep being lost, or without a GPU', async () => {
    const dataset = createDataset();
    const fail = vi.fn<() => void>();
    const unsubscribe = onFailure.subscribe(fail);
    vi.spyOn(console, 'error').mockReturnValue();

    for (let i = 0; i < 3; i++) {
      expect(fail).not.toHaveBeenCalled();
      await acquireSharedResources(dataset);
      loseDevice({ message: 'reset', reason: 'unknown' });
      await vi.runAllTimersAsync();
    }
    expect(fail).toHaveBeenCalledOnce();

    vi.stubGlobal('navigator', {});
    await expect(acquireSharedResources(createDataset())).rejects.toThrow(
      'GPUAdapter',
    );
    expect(fail).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it('uses a device per dataset', async () => {
    await acquireSharedResources(createDataset());
    await acquireSharedResources(createDataset());

    expect(requestDevice).toHaveBeenCalledTimes(2);
  });
});
