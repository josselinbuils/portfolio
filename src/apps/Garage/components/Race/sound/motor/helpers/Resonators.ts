import { type Mode } from '../engines';

/** What rings when it is hit: the metal around a motor. */
export class Resonators {
  private readonly factors: Float64Array;
  private input1 = 0;
  private input2 = 0;
  private readonly states: Float64Array;

  constructor(modes: Mode[], sampleRate: number) {
    this.factors = new Float64Array(modes.length * 3);
    this.states = new Float64Array(modes.length * 2);

    modes.forEach(([frequency, sharpness, gain], index) => {
      const angle = (2 * Math.PI * frequency) / sampleRate;
      const decay = Math.exp(-angle / (2 * sharpness));

      this.factors.set(
        [
          2 * decay * Math.cos(angle),
          -(decay ** 2),
          (gain * (1 - decay ** 2)) / 2,
        ],
        index * 3,
      );
    });
  }

  play(input: number): number {
    const { factors, states } = this;
    const change = input - this.input2;
    let output = 0;

    this.input2 = this.input1;
    this.input1 = input;

    for (
      let mode = 0, state = 0;
      state < states.length;
      mode += 3, state += 2
    ) {
      const value =
        factors[mode] * states[state] +
        factors[mode + 1] * states[state + 1] +
        factors[mode + 2] * change;

      states[state + 1] = states[state];
      states[state] = value;
      output += value;
    }
    return output;
  }
}
