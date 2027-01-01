import { type Size } from '@/platform/interfaces/Size';

import { type Film } from '../../types/Film';
import { type Media, type MediaList } from '../../types/Media';
import { getFraming } from '../../utils/frame';
import { type Picture } from '../../utils/paintFilm';
import {
  getPlaces,
  getPlacesAt,
  getSourceTime,
  type Place,
} from '../../utils/places';
import { PictureReader } from './PictureReader';

/** Reads the pictures of the clips, in the order of the film. */
export class FilmPictures {
  private readonly readers = new Map<
    number,
    {
      pictures: ReturnType<PictureReader['read']>;
      reader: PictureReader;
    }
  >();

  constructor(
    private readonly film: Film,
    private readonly medias: MediaList,
    private readonly size: Size,
    private readonly frameRate: number,
    private readonly frameCount: number,
  ) {}

  close(): void {
    this.readers.forEach(({ reader }) => reader.close());
  }

  /** By id of the clips shown at this time. */
  async read(time: number): Promise<Map<number, Picture>> {
    const pictures = new Map<number, Picture>();
    const places = getPlacesAt(getPlaces(this.film.clips), time);

    for (const place of places) {
      const { clip } = place;
      const media = this.medias[clip.mediaId];

      if (media) {
        const image = media.image ?? (await this.readNext(place, media));

        if (image) {
          pictures.set(clip.id, {
            height: image.height,
            image,
            width: image.width,
          });
        }
      }
    }
    for (const [clipId, { reader }] of this.readers) {
      if (!places.some(({ clip }) => clip.id === clipId)) {
        reader.close();
        this.readers.delete(clipId);
      }
    }
    return pictures;
  }

  /** The times of the pictures are known in advance, which is a lot faster. */
  private getTimes(place: Place): number[] {
    const times = Array.from(
      { length: this.frameCount },
      (_, index) => index / this.frameRate,
    );
    return times
      .filter((time) => time >= place.from && time < place.end)
      .map((time) => getSourceTime(place, time));
  }

  private open(place: Place, media: Media) {
    const { from, to } = getFraming(place.clip, media, this.size);
    const reader = new PictureReader(
      media,
      Math.ceil(media.height * Math.min(to.height / from.height, 1)),
      2,
    );
    const opened = { pictures: reader.read(this.getTimes(place)), reader };

    this.readers.set(place.clip.id, opened);
    return opened;
  }

  private async readNext(place: Place, media: Media) {
    const { pictures } =
      this.readers.get(place.clip.id) ?? this.open(place, media);

    return (await pictures.next()).value ?? undefined;
  }
}
