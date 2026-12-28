import { type MinitelText } from './MinitelText';

export type MinitelComment = {
  author: string;
  id: string;
  replies: MinitelThread;
  /** Not all the sites give it. */
  score?: number;
  since: string;
  text: MinitelText;
};

export type MinitelThread = (MinitelComment | MoreComments)[];

/** Comments left out of an answer. */
export type MoreComments = {
  /** With their own replies. Zero when the site does not tell. */
  count: number;
  id: string;
  /** What to ask to the server. */
  ids?: string[];
  /** Page that shows them, when the server cannot give them. */
  url?: string;
};
