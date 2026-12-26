/** Text written on a site, with its links and its pictures at their place. */
export type MinitelText = (string | TextLink | TextPicture)[];

export type TextLink = { label: string; url: string };

export type TextPicture = {
  height: number;
  /** Only the GIFs have one. */
  stillUrl?: string;
  url: string;
  /** Not always known. */
  width?: number;
};
