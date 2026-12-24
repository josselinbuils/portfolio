import { type Dataset } from '@/apps/DICOMViewer/models/Dataset';

// Lets the viewports be replaced without sending the volume again
const RELEASE_DELAY_MS = 1000;

export type SharedResources = {
  device: GPUDevice;
  keepTexture?: GPUTexture;
  pixelDataTexture?: GPUTexture;
};

const entries = new Map<
  Dataset,
  {
    promise: Promise<SharedResources>;
    releaseTimeoutId?: number;
    useCount: number;
  }
>();

/** Gives the device and the textures common to all the views of a dataset. */
export async function acquireSharedResources(
  dataset: Dataset,
): Promise<SharedResources> {
  let entry = entries.get(dataset);

  if (entry === undefined) {
    entry = { promise: createSharedResources(), useCount: 0 };
    entries.set(dataset, entry);
  }
  window.clearTimeout(entry.releaseTimeoutId);
  entry.useCount++;

  try {
    return await entry.promise;
  } catch (error) {
    entries.delete(dataset);
    throw error;
  }
}

export function releaseSharedResources(dataset: Dataset): void {
  const entry = entries.get(dataset);

  if (entry === undefined) {
    return;
  }
  entry.useCount--;

  if (entry.useCount === 0) {
    entry.releaseTimeoutId = window.setTimeout(() => {
      entries.delete(dataset);
      // Also destroys the textures
      void entry.promise.then(({ device }) => device.destroy());
    }, RELEASE_DELAY_MS);
  }
}

async function createSharedResources(): Promise<SharedResources> {
  const adapter = await navigator.gpu.requestAdapter();

  if (!adapter) {
    throw new Error('No appropriate GPUAdapter found.');
  }

  return { device: await adapter.requestDevice() };
}
