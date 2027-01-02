import { getGain, LOOP_NAMES, type LoopName, type Voice } from './sounds';

export type Listener = 'cabin' | 'helmet' | 'outside';

/** What a vehicle does on the road. */
export type Ride = {
  /** From 0 to 1, as the controls. */
  brake: number;
  isBike: boolean;
  isOnGrass: boolean;
  /** Along the barrier. */
  isScraping: boolean;
  /** From 0 to 1, what the tyres do to turn. */
  load: number;
  /** In m/s. */
  speed: number;
};

/** In seconds, how long each sound takes to follow. */
export const SMOOTHING: Record<LoopName, number> = {
  cabin: 0.1,
  grass: 0.06,
  scrape: 0.07,
  squeal: 0.15,
  tyres: 0.06,
  wind: 0.25,
};

/** In m/s, the one of the levels below. */
const PACE = 100 / 3.6;
/** From which use of the tyres they squeal. */
const SQUEAL_START = 0.85;

/** What each place hears at 100 km/h of a car at its limit: a level in dB, and the cutoff of what is in between in Hz. */
const PLACES: Record<
  Listener,
  Record<LoopName, [level: number, cutoff: number]>
> = {
  cabin: {
    cabin: [-22, 20_000],
    grass: [-22, 450],
    scrape: [-14, 1500],
    squeal: [-22, 2200],
    tyres: [-Infinity, 20_000],
    wind: [-20, 400],
  },
  helmet: {
    cabin: [-Infinity, 20_000],
    grass: [-15, 2500],
    scrape: [-9, 6000],
    squeal: [-15, 5000],
    tyres: [-26, 2500],
    wind: [-21, 480],
  },
  outside: {
    cabin: [-Infinity, 20_000],
    grass: [-12, 9000],
    scrape: [-7, 9000],
    squeal: [-12, 20_000],
    tyres: [-15, 20_000],
    wind: [-30, 700],
  },
};

export function createRoadSounds(): Record<LoopName, Voice> {
  const create = (): Voice => ({ cutoff: 20_000, gain: 0, rate: 1 });

  return {
    cabin: create(),
    grass: create(),
    scrape: create(),
    squeal: create(),
    tyres: create(),
    wind: create(),
  };
}

/**
 * Changes the sounds into the ones of a vehicle, heard from a place. What is not a number counts for nothing, as Web Audio
 * would refuse it.
 */
export function setRoadSounds(
  sounds: Record<LoopName, Voice>,
  ride: Ride,
  listener: Listener,
): void {
  const { isBike, isOnGrass, isScraping } = ride;
  const load = clamp(ride.load || 0, 0, 1);
  // The same pedal goes backwards once the vehicle is stopped
  const brake = ride.speed > 0 ? clamp(ride.brake || 0, 0, 1) : 0;
  const pace = Math.min(Math.abs(ride.speed || 0) / PACE, 3);
  const use = Math.hypot(load, brake * Math.sqrt(1 - load ** 2));
  const slide = clamp((use - SQUEAL_START) / (1 - SQUEAL_START), 0, 1);

  for (const name of LOOP_NAMES) {
    const [level, cutoff] = PLACES[listener][name];

    sounds[name].cutoff = cutoff;
    sounds[name].gain = getGain(name, level);
  }
  const { cabin, grass, scrape, squeal, tyres, wind } = sounds;

  // The law of CNOSSOS-EU, the European method: 10 dB when the speed doubles, and a pitch that moves little
  tyres.gain *= pace ** 1.7 * (isBike ? 0.56 : 1) * (isOnGrass ? 0.15 : 1);
  tyres.rate = clamp(1.07 * pace ** 0.18, 0.5, 2);

  cabin.gain *= pace ** 1.5 * (isOnGrass ? 0.5 : 1);
  cabin.rate = clamp(pace ** 0.12, 0.5, 2);

  // Lower as the tyres slide more, and not much of it in a straight line
  squeal.gain *=
    slide ** 1.5 *
    (0.35 + 0.65 * load) *
    clamp(3 * pace - 0.3, 0, 1) *
    (isOnGrass ? 0 : 1) *
    (isBike ? 0.4 : 1);
  squeal.rate = (isBike ? 1.2 : 1.06) - 0.12 * slide;

  grass.gain *=
    (isOnGrass ? 1 : 0) * pace ** 1.3 * (0.7 + 0.5 * use) * (isBike ? 0.63 : 1);
  grass.rate = clamp(1.1 * pace ** 0.25, 0.5, 2);
  grass.cutoff *= 0.4 + 0.6 * use;

  scrape.gain *= isScraping ? Math.min(pace, 1.3) : 0;
  scrape.rate = clamp(1.2 * pace ** 0.3, 0.5, 2);
  scrape.cutoff *= clamp(0.3 + pace, 0, 1);

  // 15.5 dB(A) when the speed doubles, with what the filter lets through
  wind.gain *= pace ** 2.17;
  wind.rate = clamp(pace ** 0.35, 0.5, 2);
  wind.cutoff *= clamp(pace ** 0.5, 0.3, 2);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
