export type Image = {
  resolutions?: ImageResolution[];
  source: ImageResolution;
};

export type ImageResolution = {
  height: number;
  url: string;
  width: number;
};

export type RedditImage = {
  photoUrl: string;
  thumbnailUrl: string;
};

export type RedditPost = {
  author: string;
  id: string;
  images: RedditImage[];
  numComments: number;
  permalink: string;
  preview: Image | undefined;
  score: number;
  since: string;
  stickied: boolean;
  subreddit: string;
  text: string;
  title: string;
};
