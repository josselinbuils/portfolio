/** White, between -1 and 1. */
export class Noise {
  private readonly state: Int32Array;

  constructor(seed: number) {
    this.state = Int32Array.of(seed * 7919 + 1);
  }

  next(): number {
    const { state } = this;

    state[0] ^= state[0] << 13;
    state[0] ^= state[0] >>> 17;
    state[0] ^= state[0] << 5;

    return state[0] / 2 ** 31;
  }
}
