import { describe, expect, it } from 'vitest';

import { mixSound, toStereo } from './mixSound';

describe('mixSound', () => {
  const ramp = { channels: [Float32Array.from([0, 1, 2, 3, 4, 5])], start: 10 };
  const mix = (firstPosition: number, step: number, gain = 1) => {
    const output = [new Float32Array(4), new Float32Array(4)];

    mixSound(output, ramp, firstPosition, step, () => gain);
    return output.map((samples) => [...samples]);
  };

  it('reads the samples on both sides', () => {
    expect(mix(11, 1)).toEqual([
      [1, 2, 3, 4],
      [1, 2, 3, 4],
    ]);
  });

  it('plays slower and softer', () => {
    expect(mix(11, 0.5, 0.5)[0]).toEqual([0.5, 0.75, 1, 1.25]);
  });

  it('is silent out of the sound', () => {
    expect(mix(8, 1)[0]).toEqual([0, 0, 0, 1]);
    expect(mix(15, 1)[0]).toEqual([5, 0, 0, 0]);
  });

  it('adds the sounds', () => {
    const output = [new Float32Array([1]), new Float32Array([1])];

    mixSound(output, ramp, 12, 1, () => 1);
    expect([...output[0]]).toEqual([3]);
  });

  it('keeps the voices of the films with more speakers', () => {
    const [left, right] = toStereo(
      [0.1, 0.2, 0.5].map((sample) => new Float32Array([sample])),
    );

    expect(left[0]).toBeCloseTo(0.45);
    expect(right[0]).toBeCloseTo(0.55);
  });
});
