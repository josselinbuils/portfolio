import { Subject } from '@josselinbuils/utils/Subject';

import { type Dataset } from '@/apps/DICOMViewer/models/Dataset';

// Without inline types, which would keep the import and load it with the planes
import type { VolumePreparation } from '../volume/helpers/VolumePreparation';

/** A scan that keeps losing its device would block the page again and again. */
const MAX_LOSSES = 3;
// Lets the viewports be replaced without sending the volume again
const RELEASE_DELAY_MS = 1000;

export type SharedResources = {
  device: GPUDevice;
  pixelDataTexture?: GPUTexture;
  /** For the 3D views. */
  preparation?: VolumePreparation;
};

type Entry = {
  lossCount: number;
  promise?: Promise<SharedResources>;
  releaseTimeoutId?: number;
  useCount: number;
};

/** The resources of the dataset are lost, but can be acquired again. */
export const onDeviceLost = new Subject<Dataset>();
/** Nothing can be drawn anymore. */
export const onFailure = new Subject<void>();

const entries = new Map<Dataset, Entry>();

/** Gives the device and the textures common to all the views of a dataset. */
export async function acquireSharedResources(
  dataset: Dataset,
): Promise<SharedResources> {
  let entry = entries.get(dataset);

  if (entry === undefined) {
    entry = { lossCount: 0, useCount: 0 };
    entries.set(dataset, entry);
  }
  window.clearTimeout(entry.releaseTimeoutId);
  entry.useCount++;
  entry.promise ??= createSharedResources(dataset, entry);

  try {
    return await entry.promise;
  } catch (error) {
    entries.delete(dataset);
    onFailure.next();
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
      void entry.promise?.then(({ device, preparation }) => {
        preparation?.destroy();
        // Also destroys the textures
        device.destroy();
      });
    }, RELEASE_DELAY_MS);
  }
}

export async function requestAdapter(): Promise<GPUAdapter> {
  // Missing in the browsers without WebGPU
  const gpu = navigator.gpu as GPU | undefined;
  const adapter = await gpu?.requestAdapter();

  if (!adapter) {
    throw new Error('No appropriate GPUAdapter found.');
  }
  return adapter;
}

async function createSharedResources(
  dataset: Dataset,
  entry: Entry,
): Promise<SharedResources> {
  const adapter = await requestAdapter();
  const device = await adapter.requestDevice();

  void device.lost.then(({ message, reason }) => {
    if (reason === 'destroyed') {
      return;
    }
    console.error(`GPU device lost: ${message}`);
    delete entry.promise;
    entry.lossCount++;

    if (entry.lossCount < MAX_LOSSES) {
      onDeviceLost.next(dataset);
    } else {
      onFailure.next();
    }
  });
  return { device };
}
