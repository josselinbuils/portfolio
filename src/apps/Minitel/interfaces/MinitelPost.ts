export type MinitelPost = {
  author: string;
  /** Where the server gives the comments. */
  commentsPath: string;
  id: string;
  images: PostImage[];
  /** Page that the post is about. */
  link?: { site: string; url: string };
  numComments: number;
  /** Part of the site it was posted in. */
  place: string;
  /** Not all the posts have one. */
  score?: number;
  since: string;
  text: string;
  title: string;
  /** Page of the post on its site. */
  url: string;
};

export type PostImage = {
  height: number;
  photoUrl: string;
  thumbnailUrl: string;
  width: number;
};
