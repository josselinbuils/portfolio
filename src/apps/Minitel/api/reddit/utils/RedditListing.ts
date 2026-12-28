export type RedditApiComment = {
  author: string;
  body: string;
  created_utc: number;
  id: string;
  /** Name of its post, like "t3_abc". */
  link_id: string;
  media_metadata?: Record<string, RedditApiMedia> | null;
  parent_id: string;
  permalink: string;
  replies?: '' | RedditApiThread;
  score: number;
  stickied?: boolean;
};

export type RedditApiImage = {
  resolutions?: RedditApiImageResolution[];
  source: RedditApiImageResolution;
  /** Only the animated ones have a video. */
  variants?: { mp4?: RedditApiImage };
};

/** Picture of a gallery or of a text, "u" is missing from the animated ones. */
export type RedditApiMedia = {
  p?: RedditApiMediaResolution[];
  s?: Partial<RedditApiMediaResolution> & { gif?: string };
};

/** Stands for the comments left out of an answer. */
export type RedditApiMoreComments = {
  /** Their ids, without the ones of their replies. */
  children: string[];
  /** With their replies. */
  count: number;
  parent_id: string;
};

export type RedditApiPost = {
  author: string;
  created_utc: number;
  /** The post that a crosspost shares, with its media. */
  crosspost_parent_list?: RedditApiPost[];
  gallery_data?: { items: { media_id: string }[] } | null;
  id: string;
  media?: { reddit_video?: RedditApiVideo } | null;
  media_metadata?: Record<string, RedditApiMedia> | null;
  num_comments: number;
  over_18: boolean;
  permalink: string;
  preview?: { images: RedditApiImage[]; reddit_video_preview?: RedditApiVideo };
  score: number;
  selftext: string;
  subreddit: string;
  subreddit_name_prefixed: string;
  title: string;
  url?: string;
};

/** Comments, or the replies to one of them. */
export type RedditApiThread = RedditListing<
  RedditApiComment | RedditApiMoreComments
>;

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

type RedditApiMediaResolution = {
  u: string;
  x: number;
  y: number;
};

type RedditApiVideo = {
  duration: number;
  /** Without any sound. */
  fallback_url: string;
  has_audio: boolean;
  hls_url: string;
  is_gif: boolean;
};
