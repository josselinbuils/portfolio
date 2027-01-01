import { create } from 'zustand/react';

import { type Model } from '../types/Model';
import { type Progress } from '../types/Progress';

type ProgressState = {
  /** What the browser has kept of the document that is being built. */
  preview?: Model;
  progress?: Progress;
};

/** Apart from the other states, as it changes a lot while a document is built. */
export const useProgressStore = create<ProgressState>(() => ({}));

export async function followDownload<Content>(
  name: string,
  download: Promise<Content>,
): Promise<Content> {
  useProgressStore.setState({ progress: { kind: 'download', name } });

  try {
    return await download;
  } finally {
    useProgressStore.setState({ progress: undefined });
  }
}
