import { create } from 'zustand/react';

/** A click on the image, 1 to add what is under it, 0 to leave it out. */
export type ObjectPoint = { label: 0 | 1; x: number; y: number };

type ObjectState = {
  downloadedBytes: number;
  downloadSize: number;
  failure: null | { message: string; retry?: () => void };
  points: ObjectPoint[];
  /** Part of the enlargement that is done. */
  ratio: number;
  status:
    | 'blurring'
    | 'consent'
    | 'enlarging'
    | 'filling'
    | 'idle'
    | 'loading'
    | 'segmenting';
  /** Of the points to come, which otherwise replace the ones before. */
  tapLabel?: 0 | 1;
};

export const useObjectStore = create<ObjectState>(() => ({
  downloadedBytes: 0,
  downloadSize: 0,
  failure: null,
  points: [],
  ratio: 0,
  status: 'idle',
}));
