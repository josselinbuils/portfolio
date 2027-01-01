import { AudioBufferSink } from 'mediabunny';

import { type Media } from '../types/Media';
import { readFile } from './helpers/readFile';

/** Per second. */
export const PEAK_RATE = 20;

/** The loudest sample of each part of a second, from 0 to 1. */
export async function readPeaks({
  duration,
  file,
}: Media): Promise<Float32Array> {
  return readFile(file, async (input) => {
    const peaks = new Float32Array(Math.ceil(duration * PEAK_RATE));
    const sink = new AudioBufferSink((await input.getPrimaryAudioTrack())!);

    for await (const { buffer, timestamp } of sink.buffers()) {
      const samples = buffer.getChannelData(0);

      for (let index = 0; index < samples.length; index++) {
        const peak = Math.floor(
          (timestamp + index / buffer.sampleRate) * PEAK_RATE,
        );
        // Out of the array, nothing is written
        peaks[peak] = Math.max(peaks[peak], Math.abs(samples[index]));
      }
    }
    return peaks;
  });
}
