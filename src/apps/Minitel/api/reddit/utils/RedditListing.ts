export type RedditApiComment = {
  author: string;
  body?: string;
  created_utc: number;
  depth: number;
  id: string;
  replies?: '' | RedditListing<RedditApiComment>;
  score: number;
  stickied?: boolean;
};

export type RedditApiImage = {
  resolutions?: RedditApiImageResolution[];
  source: RedditApiImageResolution;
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
  preview?: { images: RedditApiImage[] };
  score: number;
  selftext: string;
  subreddit: string;
  subreddit_name_prefixed: string;
  title: string;
  url?: string;
};

export type RedditListing<T> = {
  data: {
    children: { data: T }[];
  };
};

type RedditApiImageResolution = {
  height: number;
  url: string;
  width: number;
};

/** Picture of a gallery, "u" is missing from the animated ones. */
type RedditApiMedia = {
  p?: RedditApiMediaResolution[];
  s?: Partial<RedditApiMediaResolution>;
};

type RedditApiMediaResolution = {
  u: string;
  x: number;
  y: number;
};
