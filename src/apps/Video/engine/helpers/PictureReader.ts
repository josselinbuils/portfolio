import { CanvasSink, type Input, type WrappedCanvas } from 'mediabunny';

import { type Media } from '../../types/Media';
import { createInput } from './readFile';

/** Reads pictures of a video at any time of it. */
export class PictureReader {
  private readonly input: Input;
  private readonly sink: Promise<{ firstTime: number; sink: CanvasSink }>;

  constructor({ file }: Media, height: number, poolSize?: number) {
    this.input = createInput(file);
    this.sink = this.open(height, poolSize);
  }

  close(): void {
    this.input.dispose();
  }

  /** One for each time, which have to be in order. */
  async *read(
    times: number[],
  ): AsyncGenerator<undefined | WrappedCanvas['canvas'], void> {
    const { firstTime, sink } = await this.sink;

    for await (const result of sink.canvasesAtTimestamps(
      // The sound of some videos starts before their pictures
      times.map((time) => Math.max(time, firstTime)),
    )) {
      yield result?.canvas;
    }
  }

  private async open(height: number, poolSize?: number) {
    const track = (await this.input.getPrimaryVideoTrack())!;

    return {
      firstTime: await track.getFirstTimestamp(),
      sink: new CanvasSink(track, { height, poolSize }),
    };
  }
}
