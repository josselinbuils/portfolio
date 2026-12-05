export type RedditApiPost = {
  author: string;
  created_utc: number;
  num_comments: number;
  permalink: string;
  preview?: { images: RedditApiImage[] };
  score: number;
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

type RedditApiImage = {
  resolutions?: RedditApiImageResolution[];
  source: RedditApiImageResolution;
};

type RedditApiImageResolution = {
  height: number;
  url: string;
  width: number;
};
