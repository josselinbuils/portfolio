/** Texts around the cells of a printed page, with the codes of the format. */
export type HeaderFooter = {
  /** Whether the even pages have their own texts, instead of the odd ones. */
  hasOwnEven: boolean;
  /** Whether the first page has its own texts. */
  hasOwnFirst: boolean;
  /** Whether the sides are the ones of the cells. */
  isAligned: boolean;
  /** Whether the texts follow the scale that the file gives to the cells. */
  isScaled: boolean;
  /** By name in the file. */
  texts: Readonly<Partial<Record<HeaderFooterName, string>>>;
};

export type HeaderFooterName = `${PageKind}${'Footer' | 'Header'}`;

/** With its size in points, unless it has its own one. */
export type HeaderPicture = { height?: number; image: Blob; width?: number };

export type PageKind = 'even' | 'first' | 'odd';

/** How a file asks for a sheet to be printed. */
export type PrintSettings = {
  /** Lines before which a page starts, as they are in the file. */
  breaks: { columns: readonly number[]; rows: readonly number[] };
  firstPageNumber: number;
  /** Most pages that it can take in each direction, 0 for any number. */
  fit?: { height: number; width: number };
  hasGridLines: boolean;
  headerFooter: HeaderFooter;
  /** By place in the file, such as LH for the left of the header, or LHFIRST. */
  headerPictures?: ReadonlyMap<string, HeaderPicture>;
  isCentered: { horizontally: boolean; vertically: boolean };
  /** Whether the pages beside one another come before the ones below. */
  isOverFirst: boolean;
  /** In inches, from the sides of the paper. */
  margins: {
    bottom: number;
    footer: number;
    header: number;
    left: number;
    right: number;
    top: number;
  };
  orientation?: 'landscape' | 'portrait';
  /** Code of the format. */
  paper?: number;
  scale?: number;
};
