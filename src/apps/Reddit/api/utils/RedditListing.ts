import { type Image, type ImageResolution } from '../../interfaces/RedditPost';

export type RedditApiComment = {
  author: string;
  body?: string;
  created_utc: number;
  depth: number;
  replies?: '' | RedditListing<RedditApiComment>;
  score: number;
  stickied?: boolean;
};

export type RedditApiPost = {
  author: string;
  created_utc: number;
  gallery_data?: { items: { media_id: string }[] } | null;
  id: string;
  media_metadata?: Record<string, RedditApiMedia> | null;
  num_comments: number;
  over_18: boolean;
  permalink: string;
  preview?: { images: Image[] };
  score: number;
  selftext: string;
  stickied: boolean;
  subreddit_name_prefixed: string;
  title: string;
};

export type RedditApiSubreddit = {
  icon_img?: string;
};

export type RedditListing<T> = {
  data: {
    children: { data: T }[];
  };
};

/** Picture of a gallery, "u" is missing from the animated ones. */
type RedditApiMedia = {
  p?: RedditApiMediaResolution[];
  s?: Partial<RedditApiMediaResolution>;
};

type RedditApiMediaResolution = {
  u: string;
  x: ImageResolution['width'];
  y: ImageResolution['height'];
};
