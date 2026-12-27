import fs from 'node:fs/promises';
import path from 'node:path';

import { SAMPLE_FEATURES } from '../store/sampleFeatures';
import { serialiseDocument } from '../utils/savedDocument';

/** Project that the server starts with. */
export type StartingSample = {
  getDocument: () => Promise<string>;
  getPicture: () => Promise<Buffer>;
  name: string;
};

/** The files are projects saved by the app. */
export const SAMPLES: StartingSample[] = [
  {
    ...createSample('flange', 'Flange'),
    getDocument: () =>
      Promise.resolve(
        serialiseDocument({ features: SAMPLE_FEATURES, toggledIds: [] }),
      ),
  },
  createSample('headsetHook', 'Headset hook'),
  createSample('graphicsCardSupport', 'Graphics card support'),
  createSample('trackpadSupport', 'Trackpad support'),
  createSample('displayStands', 'Display stands'),
  createSample('amplifierCase', 'Amplifier case'),
  createSample('buttonBox', 'Button box'),
  createSample('screenCase', 'Screen case'),
];

function createSample(file: string, name: string): StartingSample {
  return {
    getDocument: async () => fs.readFile(getPath(`${file}.cad`), 'utf8'),
    getPicture: async () => fs.readFile(getPath(`${file}.webp`)),
    name,
  };
}

function getPath(file: string): string {
  return path.join(import.meta.dirname, file);
}
