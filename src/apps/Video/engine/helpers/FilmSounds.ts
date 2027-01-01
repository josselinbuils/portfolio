import { AudioBufferSource, canEncodeAudio, Quality } from 'mediabunny';

import { type Film } from '../../types/Film';
import { type Media, type MediaList } from '../../types/Media';
import { getFilmLength, getPlaces } from '../../utils/places';
import { getClipVolume, getMusicVolume } from '../../utils/volumes';
import { SoundReader } from './SoundReader';

/** Bits per second. */
export const SOUND_BITRATE = 192_000;
const CHANNEL_COUNT = 2;
const SAMPLE_RATE = 48_000;
/** In samples. The volume moves in a straight line from one to the next. */
const VOLUME_STEP = 480;

/** Mixes the sound of the clips and the music, second by second. */
export class FilmSounds {
  readonly hasAny: boolean;
  readonly source = new AudioBufferSource({
    codec: 'aac',
    quality: new Quality({ bitrate: SOUND_BITRATE }),
  });
  /** In samples. */
  private end = 0;
  private readonly tracks: {
    end: number;
    from: number;
    getVolume: (time: number) => number;
    media: Media;
    reader?: SoundReader;
    speed: number;
    start: number;
  }[];

  constructor(film: Film, medias: MediaList) {
    const places = getPlaces(film.clips);
    const music = film.music && medias[film.music.mediaId];

    this.tracks = places.flatMap((place, index) => {
      const { clip, end, from } = place;
      const media = medias[clip.mediaId];

      return media?.hasSound && clip.volume > 0
        ? {
            end,
            from,
            getVolume: (time: number) =>
              getClipVolume(place, places[index + 1], time),
            media,
            speed: clip.speed,
            start: clip.start,
          }
        : [];
    });

    if (film.music && music) {
      const { music: settings } = film;

      this.tracks.push({
        end: Math.min(getFilmLength(film), music.duration),
        from: 0,
        getVolume: (time) =>
          getMusicVolume(settings, film, music.duration, time),
        media: music,
        speed: 1,
        start: 0,
      });
    }
    this.hasAny = this.tracks.length > 0;
  }

  /** In seconds of the film. */
  async addUntil(time: number): Promise<void> {
    if (!this.hasAny) {
      return;
    }
    const last = Math.round(time * SAMPLE_RATE);

    while (this.end < last) {
      const length = Math.min(last - this.end, SAMPLE_RATE);
      const start = this.end / SAMPLE_RATE;
      const end = start + length / SAMPLE_RATE;
      const buffer = new AudioBuffer({
        length,
        numberOfChannels: CHANNEL_COUNT,
        sampleRate: SAMPLE_RATE,
      });

      for (const track of this.tracks) {
        if (track.from < end && track.end > start) {
          await this.addTrack(track, buffer, start);
        } else if (track.end <= start) {
          track.reader?.close();
          track.reader = undefined;
        }
      }
      await this.source.add(buffer);
      this.end += length;
    }
  }

  close(): void {
    this.tracks.forEach(({ reader }) => reader?.close());
  }

  private async addTrack(
    track: FilmSounds['tracks'][number],
    buffer: AudioBuffer,
    start: number,
  ): Promise<void> {
    const { end, from, getVolume, media, speed } = track;
    const volumes = Array.from(
      { length: Math.ceil(buffer.length / VOLUME_STEP) + 1 },
      (_, index) => getVolume(start + (index * VOLUME_STEP) / SAMPLE_RATE),
    );

    track.reader ??= new SoundReader(media, track.start);
    await track.reader.mix(
      buffer,
      track.start + (start - from) * speed,
      speed,
      (index) => {
        const time = start + index / SAMPLE_RATE;
        const step = Math.floor(index / VOLUME_STEP);

        return time < from || time >= end
          ? 0
          : volumes[step] +
              (volumes[step + 1] - volumes[step]) *
                (index / VOLUME_STEP - step);
      },
    );
  }
}

/** Some browsers need help to write the sound. */
export async function prepareSoundEncoder(): Promise<void> {
  const canWrite = await canEncodeAudio('aac', {
    numberOfChannels: CHANNEL_COUNT,
    quality: new Quality({ bitrate: SOUND_BITRATE }),
    sampleRate: SAMPLE_RATE,
  });

  if (!canWrite) {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
    registerAacEncoder();
  }
}
