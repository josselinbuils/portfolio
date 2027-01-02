import { type Band as BandFigures } from '../engines';

/** Keeps what is between two frequencies, 6 dB per octave below and 12 above. */
export class Band {
  private readonly damping: number;
  private readonly gain: number;
  private readonly highPassShare: number;
  private readonly pace: number;
  private readonly states = new Float64Array(3);

  constructor({ from, gain, to }: BandFigures, sampleRate: number) {
    const angle = Math.tan(
      (Math.PI * Math.min(to, 0.45 * sampleRate)) / sampleRate,
    );

    this.damping = 1 / (1 + angle * (angle + Math.SQRT2));
    this.gain = gain;
    this.highPassShare = 1 - Math.exp((-2 * Math.PI * from) / sampleRate);
    this.pace = angle;
  }

  play(input: number): number {
    const { damping, highPassShare, pace, states } = this;

    states[0] += highPassShare * (input - states[0]);

    // Trapezoidal state variable filter, which stays stable up to the limit
    const rest = input - states[0] - states[2];
    const speed = damping * (states[1] + pace * rest);
    const low = states[2] + pace * speed;

    states[1] = 2 * speed - states[1];
    states[2] = low + pace * speed;
    return this.gain * low;
  }
}
