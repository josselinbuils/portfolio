export type MinitelComment = {
  author: string;
  depth: number;
  id: string;
  /** Not all the sites give it. */
  score?: number;
  since: string;
  text: string;
};
