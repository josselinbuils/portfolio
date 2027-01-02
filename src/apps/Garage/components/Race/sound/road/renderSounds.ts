import { Noise } from '../Noise';
import { SAMPLE_RATE, type SoundName, type Sounds } from './sounds';
import { Synth } from './Synth';

type Recipe = {
  /** In seconds, for what is played once: the others are loops. */
  duration?: number;
  make: (synth: Synth) => AudioNode;
};

/** In seconds, of all the loops. */
const PERIOD = 5;
/** In seconds, for the filters of a loop to settle. */
const WARM_UP = 0.5;
/** Of each sound. */
const PEAK = 0.7;
/** Per second, in the sound of something that rubs. */
const CLICK_RATE = 2600;
/** Of a sheet of metal held by its ends, in Hz. */
const RAIL = [
  172, 263, 391, 548, 733, 941, 1187, 1432, 1763, 2112, 2541, 3038, 3625, 4310,
];
/** Of the doors and the wings of a car, in Hz. */
const PANELS = [74, 121, 187, 268, 372, 530, 745, 1040];
/** Of tyres that slide, in Hz, and how loud each one is. */
const SQUEALS: [note: number, gain: number][] = [
  [715, 0.4],
  [949, 1],
  [1359, 0.7],
  [1852, 1],
];

const RECIPES: Record<SoundName, Recipe> = {
  body: {
    duration: 0.8,
    make: (synth) => {
      const shock = synth.strike(synth.noise(), { attack: 0.004, decay: 0.02 });

      return synth.ring(synth.filter(shock, 'lowpass', 600), PANELS, 12);
    },
  },
  cabin: {
    make: (synth) => {
      const rumble = synth.filter(synth.noise(), 'lowpass', 100);
      const road = synth.filter(rumble, 'highshelf', 500, 0, 8);

      return synth.filter(road, 'lowpass', 5000);
    },
  },
  crush: {
    duration: 0.5,
    make: (synth) =>
      synth.strike(synth.filter(synth.click(), 'bandpass', 1400, 0.7), {
        attack: 0.03,
        decay: 0.055,
      }),
  },
  go: { duration: 1, make: (synth) => makeHorn(synth, 930, 0.75) },
  grass: {
    make: (synth) => {
      const ground = synth.filter(synth.noise(), 'bandpass', 170, 0.6);
      const blades = synth.filter(synth.noise(), 'bandpass', 4500, 0.5);

      return synth.mix(
        [synth.tremble(synth.filter(ground, 'lowpass', 1300), 16, 0.3), 1],
        [synth.tremble(blades, 25, 0.5), 0.03],
      );
    },
  },
  rail: {
    duration: 1.1,
    make: (synth) => {
      const shock = synth.strike(synth.noise(), {
        attack: 0.002,
        decay: 0.006,
      });

      const thud = synth.filter(shock, 'lowpass', 900);

      return synth.mix([synth.ring(thud, RAIL, 55), 1], [thud, 0.04]);
    },
  },
  ready: { duration: 0.45, make: (synth) => makeHorn(synth, 620, 0.2) },
  scrape: {
    make: (synth) => {
      const clicks = synth.click();
      const rail = synth.mix([synth.ring(clicks, RAIL, 6), 1], [clicks, 0.1]);

      return synth.tremble(
        synth.filter(rail, 'highshelf', 1600, 0, -13),
        12,
        0.3,
      );
    },
  },
  squeal: {
    make: (synth) => {
      const notes = SQUEALS.map(([note, gain]): [AudioNode, number] => {
        const tone = synth.waver(synth.tone(note, [1, 0.15, 0.05]), 5, 0.025);

        return [synth.tremble(synth.waver(tone, 50, 0.02), 20, 0.4), gain];
      });
      const rubber = synth.filter(synth.noise(), 'bandpass', 1500, 1);

      return synth.filter(synth.mix(...notes, [rubber, 0.4]), 'highpass', 480);
    },
  },
  tyres: {
    make: (synth) => {
      const road = synth.filter(synth.noise(), 'lowpass', 1350, 6);

      return synth.tremble(
        synth.filter(road, 'highshelf', 3000, 0, 5),
        25,
        0.2,
      );
    },
  },
  wind: {
    make: (synth) => {
      const air = synth.filter(synth.noise(), 'lowpass', 350, -12);

      return synth.tremble(synth.filter(air, 'highpass', 50), 3, 0.2);
    },
  },
};

/** Makes all the sounds of the road, which takes a moment. */
export async function renderSounds(): Promise<Sounds> {
  const random = new Noise(1);
  const noises = {
    clicks: fill(() =>
      Math.abs(random.next()) < CLICK_RATE / SAMPLE_RATE
        ? random.next() * Math.exp(2 * random.next())
        : 0,
    ),
    hiss: fill(() => random.next()),
  };
  const sounds = await Promise.all(
    Object.entries(RECIPES).map(async ([name, { duration, make }], index) => {
      const length = (duration ?? PERIOD) * SAMPLE_RATE;
      const start = duration === undefined ? WARM_UP * SAMPLE_RATE : 0;
      const context = new OfflineAudioContext(1, start + length, SAMPLE_RATE);

      make(new Synth(context, noises, index + 1)).connect(context.destination);

      // As all that is in a loop comes back after its period, so does its sound
      const rendered = await context.startRendering();
      const samples = rendered.getChannelData(0).subarray(start);

      return [name, normalise(samples)] as const;
    }),
  );
  return Object.fromEntries(sounds) as Sounds;
}

function fill(getSample: () => number): AudioBuffer {
  const buffer = new AudioBuffer({
    length: PERIOD * SAMPLE_RATE,
    sampleRate: SAMPLE_RATE,
  });
  const samples = buffer.getChannelData(0);

  for (let index = 0; index < samples.length; index++) {
    samples[index] = getSample();
  }
  return buffer;
}

/** The one of a horn on a pole, in Hz, held for a time in seconds. */
function makeHorn(synth: Synth, note: number, hold: number): AudioNode {
  return synth.strike(synth.tone(note, [1, 0.28, 0.34, 0.08, 0.12]), {
    attack: 0.006,
    decay: 0.02,
    hold,
  });
}

function normalise(samples: Float32Array): AudioBuffer {
  const { length } = samples;
  const buffer = new AudioBuffer({ length, sampleRate: SAMPLE_RATE });
  const peak = samples.reduce(
    (max, sample) => Math.max(max, Math.abs(sample)),
    0,
  );
  buffer.getChannelData(0).set(samples.map((sample) => (PEAK * sample) / peak));

  return buffer;
}
