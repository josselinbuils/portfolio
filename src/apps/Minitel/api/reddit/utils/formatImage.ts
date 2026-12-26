import { type PostImage } from '../../../interfaces/MinitelPost';
import { type RedditApiImage, type RedditApiMedia } from './RedditListing';

const THUMBNAIL_MIN_WIDTH = 320;

export function formatImage({
  resolutions = [],
  source,
}: RedditApiImage): PostImage {
  const { height, url, width } = resolutions.at(-1) ?? source;

  return {
    height,
    photoUrl: url,
    thumbnailUrl: (
      resolutions.find((image) => image.width >= THUMBNAIL_MIN_WIDTH) ?? source
    ).url,
    width,
  };
}

/** The media that Reddit could not read have none. */
export function getMediaImage({ p = [], s = {} }: RedditApiMedia = {}):
  RedditApiImage | undefined {
  const resolutions = p.map(({ u, x, y }) => ({ height: y, url: u, width: x }));
  const url = s.u ?? (p.length === 0 ? s.gif : undefined);
  const source = url
    ? { height: s.y ?? 0, url, width: s.x ?? 0 }
    : resolutions.at(-1);

  return source && { resolutions, source };
}
