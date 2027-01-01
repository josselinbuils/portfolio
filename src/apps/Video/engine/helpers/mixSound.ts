/** Samples of a file that follow each other. */
export type SoundPart = {
  channels: Float32Array[];
  /** Place of the first sample in the file, in samples. */
  start: number;
};

/** Of the middle and the side speakers, heard on both sides. */
const SIDE_GAIN = 0.7;

/**
 * Adds a sound to the left and right samples of the film. `firstPosition` is
 * the place in the file of the first one, in samples, and `step` the number of
 * samples of the file between two of them.
 */
export function mixSound(
  output: Float32Array[],
  { channels, start }: SoundPart,
  firstPosition: number,
  step: number,
  getGain: (index: number) => number,
): void {
  for (let index = 0; index < output[0].length; index++) {
    const position = firstPosition - start + index * step;
    const before = Math.floor(position);
    const part = position - before;
    const gain = getGain(index);

    if (gain > 0) {
      output[0][index] += gain * interpolate(channels[0], before, part);
      output[1][index] +=
        gain * interpolate(channels[1] ?? channels[0], before, part);
    }
  }
}

/** The left and the right of a sound that may have another number of channels. */
export function toStereo(channels: Float32Array[]): Float32Array[] {
  const [left, right = left, center] = channels;

  return channels.length < 3
    ? [left, right]
    : [left, right].map((side) =>
        side.map((sample, index) => sample + SIDE_GAIN * center[index]),
      );
}

/** On the curve that goes through the samples around, silent out of the sound. */
function interpolate(
  samples: Float32Array,
  before: number,
  part: number,
): number {
  const at = (index: number) =>
    index >= 0 && index < samples.length ? samples[index] : 0;
  const y1 = at(before);

  if (part === 0) {
    return y1;
  }
  const y0 = at(before - 1);
  const y2 = at(before + 1);
  const y3 = at(before + 2);

  return (
    y1 +
    0.5 *
      part *
      (y2 -
        y0 +
        part *
          (2 * y0 - 5 * y1 + 4 * y2 - y3 + part * (3 * (y1 - y2) + y3 - y0)))
  );
}
