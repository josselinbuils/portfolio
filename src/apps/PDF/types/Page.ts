/** Stays the same wherever the page goes in the document, and is never given to another one. */
export type PageId = number;

/** Sizes are in points, as the page is shown. */
export type PageInfo = {
  height: number;
  id: PageId;
  /** Quarter turns to the right that the file gives to the page, from 0 to 3. */
  turns: number;
  /** Another number means that the page has to be drawn and read again. */
  version: number;
  width: number;
};

/** The whole page or, with an area, a part of it. */
export type PagePicture<Pixels = ImageBitmap> = {
  height: number;
  pixels: Pixels;
  /** Pixels per point: less than what was asked when the picture would be too large. */
  scale: number;
  width: number;
};
