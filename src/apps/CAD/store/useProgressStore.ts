import { create } from 'zustand/react';

import { type Progress } from '../types/Progress';

/** Apart from the other states, as it changes a lot while a document is built. */
export const useProgressStore = create<{ progress?: Progress }>(() => ({}));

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
