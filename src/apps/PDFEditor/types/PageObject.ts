import { type Frame } from './Geometry';

export type ObjectId = string;

/** In the order of what is drawn: `back` is behind everything. */
export type ObjectPlace = 'back' | 'backward' | 'forward' | 'front';

/** Something drawn in the content of a page. A line of text is one object, however the file cuts it. */
export type PageObject = {
  frame: Frame;
  /** Stays the same when the object is changed or put back. */
  id: ObjectId;
} & (
  | { lineIds: number[]; type: 'text' }
  | { pixelHeight: number; pixelWidth: number; type: 'picture' }
  | { type: 'drawing' | 'group' }
);
