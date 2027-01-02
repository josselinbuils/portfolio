import { type Noise } from '../../Noise';
import { type EngineFigures } from '../engines';
import { type Crankshaft } from './Crankshaft';
import { FAINT } from './FAINT';
import { type Moment } from './Moment';
import { Resonators } from './Resonators';

/** Turns per minute for which the figures of its noises are given. */
const USUAL_SPEED = 3000;
/** Per second. */
const TICK_DECAY = 9000;
/** Of the whine, for a shaft that is not perfectly centred. */
const RUNOUT = 0.25;
/** What is left of the whine without any load. */
const IDLE_WHINE = 0.4;

/** The metal, which rings with the gas that burns, the valves and the gears. */
export class EngineBlock {
  sound = 0;

  private readonly resonators: Resonators;
  private tick = 0;
  private readonly tickShare: number;

  constructor(
    private readonly figures: EngineFigures,
    private readonly noise: Noise,
    sampleRate: number,
  ) {
    this.resonators = new Resonators(figures.modes, sampleRate);
    this.tickShare = TICK_DECAY / sampleRate;
  }

  play(
    { closings, load, noise, rise, speed }: Moment,
    shaft: Crankshaft,
  ): void {
    const { knock, rattle, ticks } = this.figures.noise;
    const { gain, teeth } = this.figures.whine;
    const angle = 2 * Math.PI * shaft.place;
    const haste = speed / USUAL_SPEED;

    this.tick = Math.max((1 - this.tickShare) * this.tick, FAINT);

    if (closings > 0) {
      this.tick += closings * ticks * haste * (1 + 0.5 * this.noise.next());
    }
    this.sound = this.resonators.play(
      knock * rise +
        (this.tick + rattle * haste) * noise +
        gain *
          haste *
          (IDLE_WHINE + (1 - IDLE_WHINE) * load) *
          Math.sin(teeth * angle) *
          (1 + RUNOUT * Math.sin(angle)),
    );
  }
}
