import {
  BufferTarget,
  canEncodeVideo,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  type StreamTargetChunk,
} from 'mediabunny';

import { type Film } from '../types/Film';
import { type MediaList } from '../types/Media';
import { type Definition, getFrameSize } from '../utils/frame';
import { paintFilm } from '../utils/paintFilm';
import { getFilmLength } from '../utils/places';
import { FilmPictures } from './helpers/FilmPictures';
import {
  FilmSounds,
  prepareSoundEncoder,
  SOUND_BITRATE,
} from './helpers/FilmSounds';

/** Bits per second. */
const VIDEO_BITRATES: Record<Definition, number> = {
  720: 4_000_000,
  1080: 8_000_000,
  2160: 35_000_000,
};
const FRAME_RATES = { default: 30, max: 60, min: 24 };

export type ExportOptions = {
  definition: Definition;
  film: Film;
  media: MediaList;
  /** With each picture of the film. */
  onProgress: (time: number, canvas: OffscreenCanvas) => void;
  signal: AbortSignal;
  /** On the disk. Without any, the file is returned. */
  writable: undefined | WritableStream<StreamTargetChunk>;
};

/** Whether the browser can make a film of this size. */
export async function canExport(
  { ratio }: Film,
  definition: Definition,
): Promise<boolean> {
  return canEncodeVideo('avc', {
    ...getFrameSize(ratio, definition),
    quality: new Quality({ bitrate: VIDEO_BITRATES[definition] }),
  });
}

/** Writes the film in an MP4 file. */
export async function exportFilm({
  definition,
  film,
  media,
  onProgress,
  signal,
  writable,
}: ExportOptions): Promise<Blob | undefined> {
  const size = getFrameSize(film.ratio, definition);
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext('2d', { alpha: false })!;
  const duration = getFilmLength(film);
  const frameRate = getFrameRate(film, media);
  const frameCount = Math.ceil(duration * frameRate - 1e-6);
  const target = writable
    ? new StreamTarget(writable, { chunked: true })
    : new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const pictures = new CanvasSource(canvas, {
    codec: 'avc',
    quality: new Quality({ bitrate: VIDEO_BITRATES[definition] }),
  });
  const videos = new FilmPictures(film, media, size, frameRate, frameCount);
  const sounds = new FilmSounds(film, media);

  output.addVideoTrack(pictures, { frameRate });

  if (sounds.hasAny) {
    await prepareSoundEncoder();
    output.addAudioTrack(sounds.source);
  }
  try {
    await output.start();

    for (let index = 0; index < frameCount; index++) {
      signal.throwIfAborted();

      const time = index / frameRate;
      const shown = await videos.read(time);

      paintFilm(context, film, time, ({ clip }) => shown.get(clip.id));
      await pictures.add(time, 1 / frameRate);
      await sounds.addUntil(Math.min(time + 1, duration));
      onProgress(time, canvas);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel();
    throw error;
  } finally {
    videos.close();
    sounds.close();
  }
  return target instanceof BufferTarget
    ? new Blob([target.buffer!], { type: 'video/mp4' })
    : undefined;
}

/** In bytes. */
export function getExportSize(film: Film, definition: Definition): number {
  return (
    ((VIDEO_BITRATES[definition] + SOUND_BITRATE) * getFilmLength(film)) / 8
  );
}

/** The one of the video that has the most pictures per second. */
function getFrameRate({ clips }: Film, medias: MediaList): number {
  const frameRates = clips.flatMap(({ mediaId }) =>
    Math.round(medias[mediaId]?.frameRate ?? 0),
  );
  const frameRate = Math.max(...frameRates) || FRAME_RATES.default;

  return Math.min(Math.max(frameRate, FRAME_RATES.min), FRAME_RATES.max);
}
