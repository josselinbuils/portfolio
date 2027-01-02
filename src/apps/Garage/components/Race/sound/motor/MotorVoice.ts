import { Noise } from '../Noise';
import { type MotorFigures } from './engines';
import { type MotorControls } from './EngineVoice';
import { getFollowShare } from './helpers/getFollowShare';
import { Listener } from './helpers/Listener';
import { readControl } from './helpers/readControl';
import { Resonators } from './helpers/Resonators';

/** In seconds, how the controls are followed. */
const FOLLOW_TIME = 0.03;
/** Turns per second from which it is heard as it should. */
const FULL_SPEED = 12;
/** Of the speed: nothing turns perfectly. */
const JITTER = { share: 0.0008, size: 0.1 };
/** Of each tone: the shaft and the gears are never perfectly centred. */
const RUNOUT = { gears: 0.12, ratio: 0.359, shaft: 0.18 };
/** In turns, after which all the orders are back at 0: they are given to the thousandth. */
const PERIOD = 1000;
/** What is left of a tone without any load. */
const IDLE_LOAD = 0.3;

/** An electric motor: its magnets, its gears and what feeds it. */
export class MotorVoice {
  private carrier = 0;
  private readonly followShare: number;
  private readonly housing: Resonators;
  private jitter = 0;
  private readonly listener: Listener;
  private load = 0;
  private readonly noise: Noise;
  private readonly sources = new Float64Array(2);
  private speed = 0;
  /** For each of them: its order, its gain, and what the load adds to it. */
  private readonly tones: Float64Array;
  private turn = 0;

  constructor(
    private readonly figures: MotorFigures,
    private readonly sampleRate: number,
    seed = 1,
  ) {
    this.followShare = getFollowShare(FOLLOW_TIME, sampleRate);
    this.housing = new Resonators(figures.modes, sampleRate);
    this.listener = new Listener(figures, sampleRate);
    this.noise = new Noise(seed);
    this.tones = Float64Array.from(
      figures.tones.flatMap(([order, gain, loadShare]) => [
        order,
        gain * (1 - loadShare),
        gain * loadShare,
      ]),
    );
  }

  render(output: Float32Array, controls: MotorControls): void {
    const load = Math.abs(readControl(controls, 'load', this.load));
    const speed = readControl(controls, 'speed', this.speed);

    for (let index = 0; index < output.length; index++) {
      this.load += this.followShare * (load - this.load);
      this.speed += this.followShare * (speed - this.speed);
      this.play(controls.isSeated);
      output[index] = this.listener.sound;
    }
  }

  private play(isSeated: boolean): void {
    const { figures, load, sampleRate, sources } = this;
    const { frequency, gain, polePairs } = figures.carrier;
    const noise = this.noise.next();
    const pace = this.speed / 60;
    const loudness = Math.min(pace / FULL_SPEED, 1);

    this.jitter += JITTER.share * (noise - this.jitter);
    this.turn =
      (this.turn + (pace * (1 + JITTER.size * this.jitter)) / sampleRate) %
      PERIOD;
    this.carrier = (this.carrier + frequency / sampleRate) % 1;

    const angle = 2 * Math.PI * this.turn;
    // Lines on both sides of the one of the inverter, which is itself silent
    const field =
      Math.cos(2 * polePairs * angle) + 0.4 * Math.cos(4 * polePairs * angle);

    sources[0] = this.housing.play(
      loudness *
        (this.sing(angle, pace, load) +
          figures.rattle * noise * Math.min(pace / 100, 1)),
    );
    sources[1] =
      loudness *
      gain *
      (IDLE_LOAD + (1 - IDLE_LOAD) * load) *
      Math.sin(2 * Math.PI * this.carrier) *
      field;
    this.listener.play(sources, isSeated);
  }

  /** The tones, which follow the shaft. */
  private sing(angle: number, pace: number, load: number): number {
    const { tones } = this;
    const maxOrder = (0.45 * this.sampleRate) / Math.max(pace, 1);
    const runout =
      1 +
      RUNOUT.shaft * Math.sin(angle) +
      RUNOUT.gears * Math.sin(RUNOUT.ratio * angle);
    let sound = 0;

    for (let index = 0; index < tones.length; index += 3) {
      if (tones[index] < maxOrder) {
        sound +=
          (tones[index + 1] + tones[index + 2] * load) *
          Math.sin(tones[index] * angle);
      }
    }
    return sound * runout;
  }
}
