import {
  AudioBufferSink,
  type Input,
  type WrappedAudioBuffer,
} from 'mediabunny';

import { type Media } from '../../types/Media';
import { mixSound, type SoundPart, toStereo } from './mixSound';
import { createInput } from './readFile';

/** In seconds. The first samples that are read are not always right. */
const MARGIN = 0.1;

/** Reads the sound of a file from a time of it to another one, in order. */
export class SoundReader {
  private readonly input: Input;
  private part: SoundPart = { channels: [], start: 0 };
  private rate = 0;
  private readonly samples: AsyncGenerator<WrappedAudioBuffer, void>;

  constructor({ file }: Media, start: number) {
    this.input = createInput(file);
    this.samples = this.open(Math.max(start - MARGIN, 0));
  }

  close(): void {
    this.input.dispose();
  }

  /** Adds the sound from this time of the file to the one of the film. */
  async mix(
    output: AudioBuffer,
    time: number,
    speed: number,
    getGain: (index: number) => number,
  ): Promise<void> {
    await this.read(time, time + output.duration * speed);

    if (this.rate > 0) {
      mixSound(
        [output.getChannelData(0), output.getChannelData(1)],
        this.part,
        time * this.rate,
        (speed * this.rate) / output.sampleRate,
        getGain,
      );
    }
  }

  private async *open(start: number): AsyncGenerator<WrappedAudioBuffer, void> {
    const track = (await this.input.getPrimaryAudioTrack())!;
    yield* new AudioBufferSink(track).buffers(start);
  }

  /** Keeps only what is needed of what was read before. */
  private async read(from: number, to: number): Promise<void> {
    const { channels, start } = this.part;
    const buffers: WrappedAudioBuffer[] = [];
    let end =
      channels.length > 0
        ? (start + channels[0].length) / this.rate
        : -Infinity;

    while (end < to + MARGIN) {
      const { done, value } = await this.samples.next();

      if (done) {
        break;
      }
      buffers.push(value);
      end = value.timestamp + value.duration;
      this.rate = value.buffer.sampleRate;
    }
    if (buffers.length === 0) {
      return;
    }
    const first = Math.max(
      Math.floor((from - MARGIN) * this.rate),
      channels.length > 0
        ? start
        : Math.round(buffers[0].timestamp * this.rate),
    );
    const length = Math.max(Math.round(end * this.rate) - first, 0);
    const kept = [0, 1].map(() => new Float32Array(length));

    kept.forEach((samples, channel) => {
      if (channels.length > 0) {
        samples.set(channels[channel].subarray(first - start));
      }
    });
    for (const { buffer, timestamp } of buffers) {
      const offset = Math.round(timestamp * this.rate) - first;

      toStereo(
        Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
          buffer.getChannelData(channel),
        ),
      ).forEach((samples, channel) => {
        const shown = samples.subarray(
          Math.max(-offset, 0),
          Math.max(length - offset, 0),
        );
        kept[channel].set(shown, Math.max(offset, 0));
      });
    }
    this.part = { channels: kept, start: first };
  }
}
