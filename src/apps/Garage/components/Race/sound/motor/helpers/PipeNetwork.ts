import { type Pipe } from '../engines';
import { FAINT } from './FAINT';
import { getFollowShare } from './getFollowShare';
import { getShare } from './getShare';
import { type Moment } from './Moment';

/** How much a wave of 1 bar goes faster than a faint one. */
const STEEPNESS = 0.43;
/** Of a wave of 1 bar, by turbulence: it keeps the pipes from howling. */
const LOSS = 0.15;
/** How much the delay of a loud wave can change. */
const MAX_BEND = 0.4;
const MAX_STRETCH = 1.3;
/** In seconds: the gas that left a pipe stays turbulent for a while. */
const TURBULENCE_TIME = 0.012;
/** What an open end sends back: the lows, as the highs leave it. */
const MOUTH_GAIN = -0.97;
/**
 * In seconds, for the mean pressure of a pipe. It loses nothing, or else the
 * air would leak behind a closed throttle.
 */
const STEADY_TIME = 0.05;

/**
 * Waves of pressure that go both ways in pipes, in bar. The pipe of index i
 * has the ends 2i and 2i + 1.
 */
export class PipeNetwork {
  /** In cm², at each end. */
  readonly areas: Float64Array;
  readonly arriving: Float64Array;
  readonly leaving: Float64Array;
  /** What is heard of the open end. */
  sound = 0;
  /** How much slower than planned the sound goes, in cold gas. */
  stretch = 1;
  /** The ends on each side of a throttle, by pairs. */
  readonly throttles: number[] = [];
  /** The ends behind each cylinder. */
  readonly valves: number[] = [];

  private readonly delays: Float64Array;
  private readonly gains: Float64Array;
  private readonly joints: number[][] = [];
  private readonly memory: Float32Array;
  private mouth = 0;
  private readonly mouthShare: number;
  private readonly mouthStates = new Float64Array(2);
  private position = 0;
  private readonly shares: Float64Array;
  private readonly size: number;
  private readonly states: Float64Array;
  private readonly steadyShare: number;
  private readonly steadyStates: Float64Array;
  /** Only loud in the pipes that leave from the cylinders. */
  private readonly steepness: Float64Array;
  private turbulence = 0;
  private readonly turbulenceShare: number;
  private readonly waves: Float64Array;

  constructor(
    pipes: Pipe[],
    { isSteep, soundSpeed }: { isSteep: boolean; soundSpeed: number },
    sampleRate: number,
  ) {
    const count = pipes.length * 2;
    const nodes = new Map<string, number[]>();

    this.areas = new Float64Array(count);
    this.arriving = new Float64Array(count);
    this.delays = new Float64Array(count);
    this.gains = new Float64Array(count);
    this.leaving = new Float64Array(count);
    this.shares = new Float64Array(count);
    this.states = new Float64Array(count);
    this.steadyShare = getFollowShare(STEADY_TIME, sampleRate);
    this.steadyStates = new Float64Array(count);
    this.steepness = new Float64Array(count);
    this.turbulenceShare = getFollowShare(TURBULENCE_TIME, sampleRate);
    this.waves = new Float64Array(count);

    pipes.forEach(
      ([from, to, length, diameter, share = 0.85, gain = 0.985], index) => {
        for (const [side, node] of [from, to].entries()) {
          const end = index * 2 + side;

          this.areas[end] = (Math.PI * diameter ** 2) / 400;
          this.delays[end] = (length / soundSpeed) * sampleRate;
          this.gains[end] = gain;
          this.shares[end] = getShare(share, sampleRate);
          nodes.set(node, [...(nodes.get(node) ?? []), end]);
        }
      },
    );
    // A wave gets out when it is shorter than the mouth is wide
    const mouthRadius = pipes.find(([, to]) => to === 'mouth')![3] / 2000;
    this.mouthShare = getFollowShare(mouthRadius / soundSpeed, sampleRate);

    const longest = Math.max(...this.delays) * (1 + MAX_BEND) * MAX_STRETCH + 2;
    this.size = 2 ** Math.ceil(Math.log2(longest));
    this.memory = new Float32Array(this.size * count);

    for (const [node, ends] of nodes) {
      if (node === 'mouth') {
        [this.mouth] = ends;
      } else if (node.startsWith('throttle')) {
        this.throttles.push(...ends);
      } else if (node.startsWith('valve')) {
        [this.valves[Number(node.slice('valve'.length))]] = ends;

        if (isSteep) {
          this.steepness[ends[0] + 1] = STEEPNESS;
        }
      } else {
        this.joints.push(ends);
      }
    }
  }

  /** What gets out of the open end: the pressure heard at some distance. */
  radiate({ rush }: Moment): void {
    const { areas, arriving, leaving, mouth, mouthShare, mouthStates } = this;

    mouthStates[0] += mouthShare * (arriving[mouth] - mouthStates[0]);
    leaving[mouth] = MOUTH_GAIN * mouthStates[0];

    const speed = arriving[mouth] - leaving[mouth];

    mouthStates[1] += mouthShare * (speed - mouthStates[1]);
    // The noise of a jet follows the cube of its speed
    this.turbulence = Math.max(
      Math.abs(speed) ** 3,
      this.turbulence * (1 - this.turbulenceShare),
      FAINT,
    );
    this.sound =
      areas[mouth] * (speed - mouthStates[1] + rush * this.turbulence);
  }

  read(): void {
    const { arriving, delays, gains, memory, position, shares, size, states } =
      this;
    const { steadyShare, steadyStates, steepness, stretch, waves } = this;
    const mask = size - 1;

    for (let end = 0; end < states.length; end++) {
      const bend = steepness[end] * waves[end];
      const delay =
        delays[end] *
        stretch *
        (1 - Math.max(-MAX_BEND, Math.min(MAX_BEND, bend)));
      const whole = Math.floor(delay);
      const start = end * size;
      const near = memory[start + ((position - whole) & mask)];
      const far = memory[start + ((position - whole - 1) & mask)];

      waves[end] = near + (far - near) * (delay - whole);
      states[end] += shares[end] * (waves[end] - states[end]);
      steadyStates[end] += steadyShare * (states[end] - steadyStates[end]);

      const wave = states[end] - steadyStates[end];

      arriving[end] =
        steadyStates[end] + (gains[end] * wave) / (1 + LOSS * Math.abs(wave));
    }
  }

  /** At the joints: what arrives by a pipe leaves by all of them. */
  scatter(): void {
    const { areas, arriving, joints, leaving } = this;

    for (let index = 0; index < joints.length; index++) {
      const ends = joints[index];
      let flow = 0;
      let area = 0;

      for (let i = 0; i < ends.length; i++) {
        flow += areas[ends[i]] * arriving[ends[i]];
        area += areas[ends[i]];
      }
      for (let i = 0; i < ends.length; i++) {
        leaving[ends[i]] = (2 * flow) / area - arriving[ends[i]];
      }
    }
  }

  write(): void {
    const { leaving, memory, size } = this;
    const offset = this.position & (size - 1);

    for (let end = 0; end < leaving.length; end++) {
      memory[end * size + offset] = leaving[end ^ 1] + FAINT;
    }
    this.position = (this.position + 1) | 0;
  }
}
