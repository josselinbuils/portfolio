import {
  type MinitelPost,
  type PostImage,
  type PostVideo,
} from '../../../interfaces/MinitelPost';
import { formatSince } from '../../utils/formatSince';
import { getLink } from '../../utils/getLink';
import {
  type RedditApiImage,
  type RedditApiPost,
  type RedditListing,
} from './RedditListing';
import { toPlainText } from './toPlainText';

/** Where the posts without any link lead: to themselves, or to their media. */
const REDDIT_SITES = /(?:^|\.)(?:reddit\.com|redd\.it)$/;
const THUMBNAIL_MIN_WIDTH = 320;

/** Any subreddit can be asked for, so the adult posts are left out. */
export function formatPosts(
  listing: RedditListing<RedditApiPost>,
): MinitelPost[] {
  return listing.data.children
    .filter(({ data: post }) => !post.over_18)
    .map(({ data: post }) => ({
      author: `u/${post.author}`,
      commentsPath: `reddit/${post.subreddit}/comments/${post.id}`,
      id: post.id,
      images: getImages(post).map(formatImage),
      link: getOutsideLink(post.url),
      numComments: post.num_comments,
      place: post.subreddit_name_prefixed,
      score: post.score,
      since: formatSince(post.created_utc),
      text: toPlainText(post.selftext),
      title: post.title,
      url: `https://www.reddit.com${post.permalink}`,
      video: getVideo(post),
    }));
}

function formatImage({ resolutions = [], source }: RedditApiImage): PostImage {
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

function getImages(post: RedditApiPost): RedditApiImage[] {
  if (!post.gallery_data) {
    return post.preview?.images.slice(0, 1) ?? [];
  }
  return post.gallery_data.items.flatMap(({ media_id }) => {
    const { p = [], s } = post.media_metadata?.[media_id] ?? {};
    const resolutions = p.map(({ u, x, y }) => ({
      height: y,
      url: u,
      width: x,
    }));
    const source = s?.u
      ? { height: s.y ?? 0, url: s.u, width: s.x ?? 0 }
      : resolutions.at(-1);

    return source ? [{ resolutions, source }] : [];
  });
}

function getOutsideLink(url?: string): MinitelPost['link'] {
  const link = getLink(url);
  return link && !REDDIT_SITES.test(link.site) ? link : undefined;
}

function getVideo(post: RedditApiPost): PostVideo | undefined {
  const { media, preview } = post.crosspost_parent_list?.[0] ?? post;
  const video = media?.reddit_video ?? preview?.reddit_video_preview;
  const gif = preview?.images[0]?.variants?.mp4;

  if (!video || video.is_gif) {
    const mp4Url = video?.fallback_url ?? (gif && formatImage(gif).photoUrl);
    return mp4Url ? { mp4Url } : undefined;
  }
  return {
    hlsUrl: video.has_audio ? video.hls_url : undefined,
    // Reddit takes no video of an hour
    length: new Date(video.duration * 1000).toISOString().slice(14, 19),
    mp4Url: video.fallback_url,
  };
}
