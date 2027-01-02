import { Noise } from '../Noise';
import { type EngineFigures } from './engines';
import { Crankshaft } from './helpers/Crankshaft';
import { Cylinder } from './helpers/Cylinder';
import { EngineBlock } from './helpers/EngineBlock';
import { getFollowShare } from './helpers/getFollowShare';
import { getShare } from './helpers/getShare';
import { Hole, JET } from './helpers/Hole';
import { Listener } from './helpers/Listener';
import { createMoment } from './helpers/Moment';
import { PipeNetwork } from './helpers/PipeNetwork';
import { readControl } from './helpers/readControl';

export type MotorControls = {
  /** Whether the ignition is off, to change gear. */
  isCut: boolean;
  isSeated: boolean;
  /**
   * From 0, the throttle is closed, to 1. Negative when an electric motor slows
   * the vehicle down.
   */
  load: number;
  /** In turns per minute, 0 when it does not run. */
  speed: number;
};

/** In seconds, how the controls are followed. */
const FOLLOW_TIME = { load: 0.012, speed: 0.02 };
/** Under which it slows down with the throttle closed. */
const CLOSED_LOAD = 0.03;
/** Turns per minute, under which it is as regular as at idle. */
const MIN_ROUGH_SPEED = 2500;
/** In seconds, for the fuel that stays in the exhaust. */
const RESIDUE_TIME = { down: 0.8, up: 0.1 };
/** What still gets there with the throttle closed. */
const MIN_RESIDUE = 0.4;
/** In m/s, in a gas that gets hotter as more of it is burnt. */
const SOUND_SPEED = { coldExhaust: 470, hotExhaust: 600, intake: 345 };
/** Turns per minute with full cylinders that heat the exhaust completely. */
const HOT_SPEED = 6000;
/** In seconds. */
const HEATING_TIME = 1;
/** Turns per minute, at which its level is the one of its figures. */
const USUAL_SPEED = 6000;
/** Turns per minute, under which it is about to stop. */
const MIN_SPEED = 300;
/** Of the noises, which have neither very low nor very high notes. */
const NOISE_SHARES = { hiss: 0.5, rushFrom: 0.08, rushTo: 0.4 };
/** Of the air in the throttle, compared to the one of the valves. */
const THROTTLE_HISS = 0.15;

/** A motor that burns something: its four strokes, its pipes and its metal. */
export class EngineVoice {
  private readonly block: EngineBlock;
  private readonly crankshaft: Crankshaft;
  private readonly cylinders: Cylinder[];
  private readonly exhaust: PipeNetwork;
  private heat = 0;
  private readonly intake: PipeNetwork;
  private readonly listener: Listener;
  private readonly moment = createMoment();
  private readonly noise: Noise;
  /** From 0 to 1, the fuel left in the exhaust. */
  private residue = 0;
  private readonly rush = new Float64Array(2);
  /** Of the gap to close at each sample. */
  private readonly shares: Record<
    | 'heat'
    | 'hiss'
    | 'load'
    | 'residueDown'
    | 'residueUp'
    | 'rushFrom'
    | 'rushTo'
    | 'speed',
    number
  >;
  /** What is heard of the exhaust, the intake and the metal. */
  private readonly sources = new Float64Array(3);
  private readonly throttle = new Hole();

  constructor(
    private readonly figures: EngineFigures,
    sampleRate: number,
    seed = 1,
  ) {
    this.noise = new Noise(seed);
    this.crankshaft = new Crankshaft(figures, this.noise, sampleRate);
    this.exhaust = new PipeNetwork(
      figures.exhaust,
      { isSteep: true, soundSpeed: SOUND_SPEED.hotExhaust },
      sampleRate,
    );
    this.intake = new PipeNetwork(
      figures.intake,
      { isSteep: false, soundSpeed: SOUND_SPEED.intake },
      sampleRate,
    );
    this.cylinders = figures.firing.map(
      (_, index) =>
        new Cylinder(
          figures,
          index,
          { exhaust: this.exhaust, intake: this.intake },
          this.noise,
          sampleRate,
        ),
    );
    this.block = new EngineBlock(figures, this.noise, sampleRate);
    this.listener = new Listener(figures, sampleRate);
    this.shares = {
      heat: getFollowShare(HEATING_TIME, sampleRate),
      hiss: getShare(NOISE_SHARES.hiss, sampleRate),
      load: getFollowShare(FOLLOW_TIME.load, sampleRate),
      residueDown: getFollowShare(RESIDUE_TIME.down, sampleRate),
      residueUp: getFollowShare(RESIDUE_TIME.up, sampleRate),
      rushFrom: getShare(NOISE_SHARES.rushFrom, sampleRate),
      rushTo: getShare(NOISE_SHARES.rushTo, sampleRate),
      speed: getFollowShare(FOLLOW_TIME.speed, sampleRate),
    };
  }

  /** Follows the controls smoothly, whenever they change. */
  render(output: Float32Array, controls: MotorControls): void {
    const { crankshaft, listener, moment, shares } = this;
    const load = Math.max(readControl(controls, 'load', moment.load), 0);
    const speed = readControl(controls, 'speed', moment.speed);

    listener.gain = getLevelling(moment.speed, this.figures.levelling);

    for (let index = 0; index < output.length; index++) {
      moment.hasFuel = !controls.isCut && !crankshaft.isLimited;
      moment.load += shares.load * (load - moment.load);
      moment.speed += shares.speed * (speed - moment.speed);
      this.play(controls.isSeated);
      output[index] = listener.sound;
    }
  }

  /** Lets the air go through the throttles. */
  private breathe(): void {
    const { throttle: hole } = this;
    const { areas, arriving, leaving, throttles } = this.intake;
    const { idle, noise, throttle } = this.figures;
    const { hiss, load, speed } = this.moment;
    const closed = throttle.closed * Math.max((0.7 * speed) / idle, 1);
    const area = closed + (throttle.open - closed) * load ** 2;

    for (let index = 0; index < throttles.length; index += 2) {
      const inside = throttles[index];
      const outside = throttles[index + 1];

      hole.from = 1 + 2 * arriving[outside];
      hole.impedance = 1 + areas[inside] / areas[outside];
      hole.size = (JET * area) / areas[inside];
      hole.to = 1 + 2 * arriving[inside];
      hole.letThrough();

      const wave = hole.wave * (1 + THROTTLE_HISS * noise.hiss * hiss);

      leaving[inside] = arriving[inside] + wave;
      leaving[outside] = arriving[outside] - wave * (hole.impedance - 1);
    }
  }

  private play(isSeated: boolean): void {
    const { block, crankshaft, cylinders, exhaust, intake } = this;
    const { listener, moment, sources } = this;

    moment.charge = 0;
    moment.closings = 0;
    moment.rise = 0;
    moment.work = 0;
    this.rustle();
    this.soak();
    crankshaft.plan(moment);
    exhaust.read();
    intake.read();

    for (let index = 0; index < cylinders.length; index++) {
      cylinders[index].play(moment);
    }
    this.warm();
    this.breathe();
    exhaust.scatter();
    intake.scatter();
    exhaust.radiate(moment);
    intake.radiate(moment);
    block.play(moment, crankshaft);
    sources[0] = exhaust.sound;
    sources[1] = intake.sound;
    sources[2] = block.sound;
    exhaust.write();
    intake.write();
    crankshaft.turn(moment);
    listener.play(sources, isSeated);
  }

  /** The noises of the gas. */
  private rustle(): void {
    const { figures, moment, rush, shares } = this;
    const noise = this.noise.next();

    rush[0] += shares.rushTo * (noise - rush[0]);
    rush[1] += shares.rushFrom * (rush[0] - rush[1]);
    moment.hiss += shares.hiss * (noise - moment.hiss);
    moment.noise = noise;
    moment.rush = figures.noise.rush * (rush[0] - rush[1]);
  }

  /** Leaves fuel in the exhaust, which burns once nothing else does. */
  private soak(): void {
    const { moment, residue, shares } = this;
    const { pops } = this.figures.noise;
    const { hasFuel, load, speed } = moment;

    this.residue +=
      (load > residue ? shares.residueUp : shares.residueDown) *
      (load - residue);
    moment.isSlowing = load < CLOSED_LOAD && speed > MIN_ROUGH_SPEED;
    moment.pops =
      moment.isSlowing || (!hasFuel && speed > MIN_ROUGH_SPEED)
        ? pops * Math.max(residue, MIN_RESIDUE)
        : 0;
  }

  /** The sound goes faster in hot gas. */
  private warm(): void {
    const { charge, speed } = this.moment;
    const { coldExhaust, hotExhaust } = SOUND_SPEED;
    const wantedHeat = Math.min((charge * speed) / HOT_SPEED, 1);

    this.heat += this.shares.heat * (wantedHeat - this.heat);
    this.exhaust.stretch =
      hotExhaust / (coldExhaust + (hotExhaust - coldExhaust) * this.heat);
  }
}

/** Raises the low speeds, until the engine stops. */
function getLevelling(speed: number, levelling: number): number {
  return (
    (Math.max(speed, MIN_SPEED) / USUAL_SPEED) ** -levelling *
    Math.min(speed / MIN_SPEED, 1)
  );
}
