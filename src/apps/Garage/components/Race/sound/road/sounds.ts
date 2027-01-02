/** In Hz, of all that is heard. */
export const SAMPLE_RATE = 48_000;

/** Repeated as long as the race lasts. */
export const LOOP_NAMES = [
  'cabin',
  'grass',
  'scrape',
  'squeal',
  'tyres',
  'wind',
] as const;

export type LoopName = (typeof LOOP_NAMES)[number];
/** Played once. */
export type ShotName = 'body' | 'crush' | 'go' | 'rail' | 'ready';
export type SoundName = LoopName | ShotName;
export type Sounds = Record<SoundName, AudioBuffer>;

/** Of the sounds once rendered, in dB(A) under a full scale. For a shot, at its loudest. */
const LOUDNESS: Record<SoundName, number> = {
  body: -15.4,
  cabin: -31.7,
  crush: -23.2,
  go: -7,
  grass: -22.7,
  rail: -14.8,
  ready: -8.4,
  scrape: -26.2,
  squeal: -15.3,
  tyres: -18,
  wind: -26.7,
};

/** In dB(A) under a full scale, for a level of 0 dB: the loudest motor at full throttle. */
const REFERENCE = -20;

/** A sound to play once. */
export type Shot = Voice & { name: ShotName };

/** What to apply to a sound. */
export type Voice = {
  /** Of a low-pass filter, in Hz. */
  cutoff: number;
  gain: number;
  /** Of the playback. */
  rate: number;
};

/** The gain that gives a sound a level in dB. */
export function getGain(name: SoundName, level: number): number {
  return 10 ** ((level + REFERENCE - LOUDNESS[name]) / 20);
}
