import { type Noise } from '../../Noise';
import { type EngineFigures } from '../engines';
import { type Moment } from './Moment';

/** Of its speed, from one turn to the next one: at idle, then what load removes. */
const DRIFT = { idle: 0.05, load: 0.8 };
/** Compared to a turn: how fast it gets there. */
const DRIFT_PACE = 4;
/** In turns: at the highest speed, nothing burns during half of them. */
const LIMITER_CYCLE = 12;
/** Of the speed, meanwhile. */
const LIMITER_DROP = 0.015;
/** Of its speed, inside a turn. */
const MAX_WOBBLE = 0.3;
/** What is forgotten of its speed during a cycle. */
const OBLIVION = 0.7;

/** What turns, never quite evenly. */
export class Crankshaft {
  /** Whether nothing burns, not to go faster. */
  isLimited = false;
  /** In turns, from 0 to 1. */
  place = 0;

  private drift = 0;
  private readonly limit: number;
  private meanWork = 0;
  private turnCount = 0;
  private wantedDrift = 0;
  private wobble = 0;

  constructor(
    private readonly figures: EngineFigures,
    private readonly noise: Noise,
    private readonly sampleRate: number,
  ) {
    this.limit = 0.998 * (figures.limit ?? Infinity);
  }

  /** How much it turns in this sample. */
  plan(moment: Moment): void {
    moment.step =
      ((moment.speed / 120) * (1 + this.wobble + this.drift)) / this.sampleRate;
  }

  /** Makes it faster when the pistons push it. */
  turn({ load, speed, step, work }: Moment): void {
    const { idle, inertia } = this.figures;
    const pace = (Math.max(speed, 300) * Math.PI) / 30;
    const push = ((work - this.meanWork) * 1e5) / (inertia * pace ** 2);

    this.place += 2 * step;

    if (this.place >= 1) {
      this.place -= 1;
      this.turnCount = (this.turnCount + 1) % LIMITER_CYCLE;
      this.isLimited = speed > this.limit && this.turnCount < LIMITER_CYCLE / 2;
      this.wantedDrift =
        DRIFT.idle *
          Math.sqrt(idle / Math.max(speed, idle)) *
          (1 - DRIFT.load * load) *
          this.noise.next() -
        (this.isLimited ? LIMITER_DROP : 0);
    }
    this.drift += (this.wantedDrift - this.drift) * step * 2 * DRIFT_PACE;
    this.meanWork += (work - this.meanWork) * step * OBLIVION;
    this.wobble = Math.max(
      -MAX_WOBBLE,
      Math.min((this.wobble + push) * (1 - step * OBLIVION), MAX_WOBBLE),
    );
  }
}
