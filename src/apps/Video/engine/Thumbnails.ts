import { type Media, type MediaId } from '../types/Media';
import { PictureReader } from './helpers/PictureReader';

/** The oldest ones are read again beyond. */
const KEPT_MAX = 500;
/** In pixels, for the screens that have two of them per point. */
const HEIGHT = 216;
/** Read at once, before looking at what is asked meanwhile. */
const READ_MAX = 16;

type Request = {
  media: Media;
  onRead: (image: CanvasImageSource) => void;
  time: number;
};

type Thumbnail = { image: CanvasImageSource; mediaId: MediaId; time: number };

/** The small pictures of the videos, read when they are shown. */
export class Thumbnails {
  private isReading = false;
  private readonly readers = new Map<MediaId, PictureReader>();
  private readonly requests = new Set<Request>();
  private thumbnails: Thumbnail[] = [];

  close(): void {
    this.requests.clear();
    this.readers.forEach((reader) => reader.close());
  }

  /** The one read closest to this time. */
  getClosest({ id }: Media, time: number): CanvasImageSource | undefined {
    const getDistance = (thumbnail: Thumbnail) =>
      Math.abs(thumbnail.time - time);

    return this.thumbnails
      .filter(({ mediaId }) => mediaId === id)
      .reduce<Thumbnail | undefined>(
        (closest, thumbnail) =>
          closest && getDistance(closest) <= getDistance(thumbnail)
            ? closest
            : thumbnail,
        undefined,
      )?.image;
  }

  /** Gives the closest picture, then the right one. Returns how to stop it. */
  watch(
    media: Media,
    time: number,
    onRead: (image: CanvasImageSource) => void,
  ): () => void {
    const closest = media.image ?? this.getClosest(media, time);
    const request = { media, onRead, time };

    if (closest) {
      onRead(closest);
    }
    if (
      media.kind === 'video' &&
      !this.thumbnails.some(
        (thumbnail) =>
          thumbnail.mediaId === media.id && thumbnail.time === time,
      )
    ) {
      this.requests.add(request);
      void this.read();
    }
    return () => this.requests.delete(request);
  }

  private getReader(media: Media): PictureReader {
    const reader =
      this.readers.get(media.id) ?? new PictureReader(media, HEIGHT);

    this.readers.set(media.id, reader);
    return reader;
  }

  private async read(): Promise<void> {
    if (this.isReading) {
      return;
    }
    this.isReading = true;

    while (this.requests.size > 0) {
      const [{ media }] = this.requests;
      const requests = [...this.requests]
        .filter((request) => request.media === media)
        .slice(0, READ_MAX)
        .toSorted((a, b) => a.time - b.time);

      try {
        let index = 0;

        for await (const image of this.getReader(media).read(
          requests.map(({ time }) => time),
        )) {
          const request = requests[index++];

          if (image) {
            this.thumbnails = [
              ...this.thumbnails.slice(1 - KEPT_MAX),
              { image, mediaId: media.id, time: request.time },
            ];
            // It may be for another picture since
            if (this.requests.has(request)) {
              request.onRead(image);
            }
          }
        }
      } catch {
        // The film can be edited without them
      }
      requests.forEach((request) => this.requests.delete(request));
    }
    this.isReading = false;
  }
}
