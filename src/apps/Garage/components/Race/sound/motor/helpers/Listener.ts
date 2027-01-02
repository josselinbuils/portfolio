import { type Band as BandFigures } from '../engines';
import { Band } from './Band';
import { getFollowShare } from './getFollowShare';

export type ListenerFigures = {
  /** Of what is heard at full load. */
  level: number;
  /** What is kept of each source. */
  views: { outside: BandFigures[]; seat: BandFigures[] };
};

/** Per second, when the listener sits down or gets up. */
const MOVE_PACE = 30;
/** In seconds, silent then louder: the motor has to settle first. */
const WARM_UP = { end: 0.6, start: 0.3 };
/** In seconds. */
const GAIN_TIME = 0.03;
/** Of the sound, which is then held back. */
const FREE_LEVEL = 0.5;

/** Mixes the sources of a motor as they are heard from outside or on board. */
export class Listener {
  /** Of everything, followed smoothly. */
  gain = 1;
  sound = 0;

  private age = 0;
  private currentGain = 0;
  private readonly gainShare: number;
  private readonly moveShare: number;
  private readonly outside: Band[];
  private readonly seat: Band[];
  private seated = 0;

  constructor(
    private readonly figures: ListenerFigures,
    private readonly sampleRate: number,
  ) {
    const { outside, seat } = figures.views;

    this.gainShare = getFollowShare(GAIN_TIME, sampleRate);
    this.moveShare = MOVE_PACE / sampleRate;
    this.outside = outside.map((band) => new Band(band, sampleRate));
    this.seat = seat.map((band) => new Band(band, sampleRate));
  }

  play(sources: Float64Array, isSeated: boolean): void {
    const outside = mix(this.outside, sources);
    const seat = mix(this.seat, sources);

    this.age += 1 / this.sampleRate;
    this.currentGain += this.gainShare * (this.gain - this.currentGain);
    this.seated += this.moveShare * ((isSeated ? 1 : 0) - this.seated);
    this.sound = limit(
      this.figures.level *
        this.currentGain *
        getWarmth(this.age) *
        (outside + this.seated * (seat - outside)),
    );
  }
}

function getWarmth(age: number): number {
  const { end, start } = WARM_UP;

  return Math.max(0, Math.min((age - start) / (end - start), 1));
}

/** Never over 1. */
function limit(sound: number): number {
  const excess = Math.abs(sound) - FREE_LEVEL;

  return excess > 0
    ? Math.sign(sound) * (FREE_LEVEL + excess / (1 + excess / (1 - FREE_LEVEL)))
    : sound;
}

function mix(bands: Band[], sources: Float64Array): number {
  let sound = 0;

  for (let index = 0; index < bands.length; index++) {
    sound += bands[index].play(sources[index]);
  }
  return sound;
}
