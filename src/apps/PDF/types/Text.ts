import { type Frame } from './Geometry';
import { type PageId } from './Page';

/** `start` and `end` are distances along the line, in points, `start` being the smallest even from right to left. */
export type Letter = {
  /** Its place in the text of the page. */
  charIndex: number;
  end: number;
  start: number;
  text: string;
};

/** Text read in the picture of a page. */
export type RecognizedText = {
  pageId: PageId;
  /** The one of the page when it was drawn. */
  version: number;
  words: RecognizedWord[];
};

export type RecognizedWord = {
  /** From the top of the highest letters of its line to the bottom of the lowest ones. */
  frame: Frame;
  /** Ends with a space, that the frame leaves out, when another word follows on the line. */
  text: string;
};

export type SearchResult = {
  matches: TextMatch[];
  /** Where to go on in the list of pages. The document is searched when there is none. */
  nextIndex?: number;
};

/** State of the text being typed, after each change. */
export type TextEdit = {
  /** Whether it takes line breaks, as a text added by the app. */
  canBreak: boolean;
  /** Name of the font of the file, to show. */
  fontName: string;
  /** Whether the words go from a line to the next. Only for a paragraph of the file, whose lines are otherwise changed one by one. */
  isWrapped?: boolean;
  /** Never empty: a line without letters still gives the place of the caret. */
  lines: TextLine[];
  /** Sentence to show, such as the letters that come from another font. */
  notice?: string;
  style: TextStyle;
};

/** `original` is the font that the line has in the file. */
export type TextFont = 'mono' | 'original' | 'sans' | 'serif';

/** Letters that follow each other on a line, up to the end of the line or to a large gap, as between two cells. */
export type TextLine = Frame & {
  /** Only for the current version of the page. */
  id: number;
  letters: Letter[];
  /** What comes between this line and the next one when both are copied. Nothing in a paragraph being typed, whose letters hold its spaces. */
  separator: '' | '\n' | '\t';
};

export type TextMatch = {
  /** One for each line that it covers. */
  frames: Frame[];
  pageId: PageId;
};

export type TextStyle = {
  /** Such as `#1a2b3c`. */
  color: string;
  font: TextFont;
  isBold: boolean;
  isItalic: boolean;
  /** In points, as shown. */
  size: number;
};
