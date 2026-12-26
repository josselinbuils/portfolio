import { type MinitelText } from './MinitelText';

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
  text: MinitelText;
  title: string;
  /** Page of the post on its site. */
  url: string;
  /** Its picture is the first image. */
  video?: PostVideo;
};

export type PostImage = {
  height: number;
  photoUrl: string;
  thumbnailUrl: string;
  width: number;
};

export type PostVideo = {
  /** With its sound, but not all the browsers play HLS. */
  hlsUrl?: string;
  /** Like "01:30". A GIF has none, it plays by itself in a loop. */
  length?: string;
  /** Without any sound. */
  mp4Url: string;
};
