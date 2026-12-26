import {
  type MinitelText,
  type TextPicture,
} from '../../../interfaces/MinitelText';
import { ADDRESS, createTextParts } from '../../utils/createTextParts';
import { getLink } from '../../utils/getLink';
import { formatImage, getMediaImage } from './formatImage';
import { type RedditApiPost } from './RedditListing';

const GIPHY_ID = /^giphy\|(\w+)/;
const GIPHY_HEIGHT = 200;
const LINK =
  /(!?)\[((?:\\.|[^\\[\]])*)\]\(((?:\([^\s()]*\)|[^\s()])*)(?:\s[^)]*)?\)/g;
/** The last one keeps the emotes of the subreddits. */
const PICTURE_SITES =
  /(?:^|\.)(?:redd\.it|redditmedia\.com|redditstatic\.com)$|^reddit-econ-prod-assets-permanent\.s3\.amazonaws\.com$/;
const UPLOAD_ID = /^https:\/\/(?:i|preview)\.redd\.it\/(?:[\w-]*-)?(\w+)\./;

type Media = RedditApiPost['media_metadata'];

/** Removes the Markdown syntax. The media are the pictures that the text can show. */
export function markdownToText(markdown: string, media?: Media): MinitelText {
  const { join, keep, keepLink } = createTextParts();

  function keepTarget(target: string, label = '', isPicture = false): string {
    const address = target.replaceAll('\\', '');
    const picture = getPicture(address, media);
    const text = clean(label);

    if (picture) {
      // The label of a picture only tells its type, the one of a link is a caption
      return isPicture || !text ? keep(picture) : `${keep(picture)}\n${text}`;
    }
    return keepLink(
      address.startsWith('/') ? `https://www.reddit.com${address}` : address,
      getLink(text)?.site ?? (text || undefined),
    );
  }

  return join(
    clean(
      markdown
        .replace(/&#x200B;|\u200B/g, '')
        .replace(LINK, (_, mark: string, label: string, target: string) =>
          keepTarget(target, label, mark !== ''),
        )
        .replace(ADDRESS, (address) => keepTarget(address)),
    ),
  );
}

function clean(markdown: string): string {
  return markdown
    .replace(/^[ \t]*(?:#{1,6}|>|[*-])[ \t]+/gm, '')
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/\\([^\w\s])/g, '$1')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/** The target is the address or the id of a picture. */
function getPicture(target: string, media: Media): TextPicture | undefined {
  const giphyId = GIPHY_ID.exec(target)?.[1];

  if (giphyId) {
    const folder = `https://media.giphy.com/media/${giphyId}`;

    return {
      height: GIPHY_HEIGHT,
      stillUrl: `${folder}/${GIPHY_HEIGHT}_s.gif`,
      url: `${folder}/${GIPHY_HEIGHT}.webp`,
    };
  }
  const id = UPLOAD_ID.exec(target)?.[1] ?? target;
  const medium = media && Object.hasOwn(media, id) ? media[id] : undefined;
  const image = getMediaImage(medium);

  if (!image) {
    return;
  }
  const { height, thumbnailUrl, width } = formatImage(image);
  const gifUrl = medium?.s?.gif;
  const picture = {
    height,
    stillUrl: gifUrl && thumbnailUrl,
    url: gifUrl ?? thumbnailUrl,
    width,
  };
  const isSafe = [picture.url, thumbnailUrl].every((url) =>
    PICTURE_SITES.test(getLink(url)?.site ?? ''),
  );
  return isSafe ? picture : undefined;
}
