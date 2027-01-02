import { type Noise } from '../../Noise';
import { type EngineFigures } from '../engines';
import { getVariation } from './getVariation';
import { Hole, JET } from './Hole';
import { type Moment } from './Moment';
import { type PipeNetwork } from './PipeNetwork';

/** In cycles of two turns: a cycle starts just before the gas burns. */
const ADVANCE = 30 / 720;
const BURN = { length: 60 / 720, start: 15 / 720 };
const GAMMA = 1.35;
/** What the gas brings when it burns, compared to its own pressure. */
const HEAT = 5.6;
/** Of the noise of the gas, compared to the exhaust. */
const INTAKE_HISS = 0.3;
/** In bar. */
const MIN_PRESSURE = 0.05;
/** In m/s, what a wave of 1 bar takes from the cylinder, or brings to it. */
const PACE = {
  exhaust: { inwards: 875, outwards: 875 },
  intake: { inwards: 345, outwards: 900 },
};
/** Of a wave made by what burns in the exhaust, in bar. */
const MIN_POP = 0.1;
/** Per second. */
const POP_DECAY = 900;
/** How much the rod leans, compared to the crank. */
const ROD = 0.14;
/** Of the opening, which makes a valve stay wide open for a while. */
const VALVE_GAIN = 1.3;

type Valve = {
  area: number;
  closes: number;
  hiss: number;
  hole: Hole;
  isOpen: boolean;
  opens: number;
  pace: { inwards: number; outwards: number };
  pipes: PipeNetwork;
};

/** The gas of one cylinder, which goes in and out through two valves. */
export class Cylinder {
  /** What it got to burn, from 0 to 1. */
  private charge = 0;
  /** In m³. */
  private readonly displacement: number;
  private readonly exhaust: Valve;
  private heat = 0;
  private readonly intake: Valve;
  private phase = 0;
  private pop = 0;
  /** In bar. */
  private pressure = 1;
  private volume = 0;

  constructor(
    private readonly figures: EngineFigures,
    private readonly index: number,
    pipes: { exhaust: PipeNetwork; intake: PipeNetwork },
    private readonly noise: Noise,
    private readonly sampleRate: number,
  ) {
    const { bore, firing, stroke, valves } = figures;

    this.displacement = (Math.PI * bore ** 2 * stroke) / 4e9;
    this.phase = (1 - firing[index] + ADVANCE) % 1;
    this.volume = this.getVolume();
    this.exhaust = {
      area: valves.exhaustArea,
      closes: getPhase(360 + valves.exhaustCloses),
      hiss: figures.noise.hiss,
      hole: new Hole(),
      isOpen: false,
      opens: getPhase(180 - valves.exhaustOpens),
      pace: PACE.exhaust,
      pipes: pipes.exhaust,
    };
    this.intake = {
      area: valves.intakeArea,
      closes: getPhase(540 + valves.intakeCloses),
      hiss: INTAKE_HISS * figures.noise.hiss,
      hole: new Hole(),
      isOpen: false,
      opens: getPhase(360 - valves.intakeOpens),
      pace: PACE.intake,
      pipes: pipes.intake,
    };
  }

  play(moment: Moment): void {
    const { exhaust, intake, noise } = this;

    this.phase = (this.phase + moment.step) % 1;
    this.turn(moment);

    if (this.breathe(exhaust, moment) && Math.abs(noise.next()) < moment.pops) {
      this.pop = MIN_POP + (1 - MIN_POP) * noise.next() ** 2;
    }
    if (this.pop > 0.001) {
      exhaust.pipes.leaving[exhaust.pipes.valves[this.index]] +=
        this.pop * (1 + moment.hiss);
      this.pop *= 1 - POP_DECAY / this.sampleRate;
    }
    if (this.breathe(intake, moment)) {
      this.mix(moment);
    }
    moment.charge += this.charge / this.figures.firing.length;
  }

  /** Lets the gas go through a valve, and tells when it closes. */
  private breathe(valve: Valve, moment: Moment): boolean {
    const { hole, pace } = valve;
    const { areas, arriving, leaving, valves } = valve.pipes;
    const { phase } = this;
    const end = valves[this.index];
    const isOpen = phase > valve.opens && phase < valve.closes;
    const isClosing = valve.isOpen && !isOpen;

    valve.isOpen = isOpen;
    leaving[end] = arriving[end];

    if (isOpen) {
      const progress = (phase - valve.opens) / (valve.closes - valve.opens);
      const lift = VALVE_GAIN * Math.sin(Math.PI * progress) ** 2;

      hole.from = this.pressure;
      hole.to = 1 + 2 * arriving[end];
      hole.size = (JET * Math.min(lift, 1) * valve.area) / areas[end];
      hole.letThrough();
      this.pressure = Math.max(
        this.pressure -
          ((hole.wave > 0 ? pace.outwards : pace.inwards) *
            areas[end] *
            1e-4 *
            hole.wave) /
            (this.volume * this.sampleRate),
        MIN_PRESSURE,
      );
      leaving[end] += hole.wave * (1 + valve.hiss * moment.hiss);
    }
    if (isClosing) {
      moment.closings++;
    }
    return isClosing;
  }

  private getVolume(): number {
    const { compression } = this.figures;
    const height = Math.cos((this.phase - ADVANCE) * 4 * Math.PI);

    return (
      this.displacement *
      (1 / (compression - 1) + (1 - height + ROD * (1 - height ** 2)) / 2)
    );
  }

  /** What will burn, once the intake has closed. */
  private mix(moment: Moment): void {
    const { noise } = this;
    const { spread, variation } = this.figures;
    const amount = this.pressure * this.volume;

    this.charge = Math.min(amount / this.displacement, 1);

    const change = getVariation(variation, moment, this.charge);

    this.heat = moment.hasFuel
      ? HEAT *
        amount *
        spread[this.index] *
        Math.max(1 + change * (noise.next() + noise.next() + noise.next()), 0)
      : 0;
  }

  /** Presses the gas, and burns it. */
  private turn(moment: Moment): void {
    const { pressure } = this;
    const volume = this.getVolume();
    const change = volume - this.volume;
    const burnt = (this.phase - BURN.start) / BURN.length;
    let rise = (-GAMMA * pressure * change) / volume;

    if (burnt > 0 && burnt < 1) {
      rise +=
        (((this.heat * Math.PI) / 2 / BURN.length) *
          Math.sin(Math.PI * burnt) *
          moment.step) /
        volume;
    }
    this.pressure += rise;
    this.volume = volume;
    moment.rise += rise;
    moment.work += (pressure - 1) * change;
  }
}

function getPhase(degrees: number): number {
  return degrees / 720 + ADVANCE;
}
