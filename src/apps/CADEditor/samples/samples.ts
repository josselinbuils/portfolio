import { SAMPLE_FEATURES } from '../store/sampleFeatures';
import { parseDocument, type SavedDocument } from '../utils/savedDocument';

export type Sample = {
  load: () => Promise<Omit<SavedDocument, 'draft'>>;
  name: string;
  picture: string;
};

const documents = import.meta.glob<string>('./*.cad', {
  import: 'default',
  query: '?raw',
});
const pictures = import.meta.glob<string>('./*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
});

/** The files are projects saved by the app. */
export const SAMPLES: Sample[] = [
  {
    load: () => Promise.resolve({ features: SAMPLE_FEATURES, toggledIds: [] }),
    name: 'Flange',
    picture: pictures['./flange.webp'],
  },
  createSample('headsetHook', 'Headset hook'),
  createSample('graphicsCardSupport', 'Graphics card support'),
  createSample('trackpadSupport', 'Trackpad support'),
  createSample('displayStands', 'Display stands'),
  createSample('amplifierCase', 'Amplifier case'),
  createSample('buttonBox', 'Button box'),
  createSample('screenCase', 'Screen case'),
];

function createSample(file: string, name: string): Sample {
  return {
    load: async () => {
      const sample = parseDocument(await documents[`./${file}.cad`]());

      if (!sample) {
        throw new Error(`The sample ${name} cannot be read.`);
      }
      return sample;
    },
    name,
    picture: pictures[`./${file}.webp`],
  };
}
