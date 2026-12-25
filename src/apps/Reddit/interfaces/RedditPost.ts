export type RedditImage = {
  height: number;
  photoUrl: string;
  thumbnailUrl: string;
  width: number;
};

export type RedditPost = {
  author: string;
  id: string;
  images: RedditImage[];
  numComments: number;
  permalink: string;
  score: number;
  since: string;
  subreddit: string;
  text: string;
  title: string;
};
