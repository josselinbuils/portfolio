import { type PageId } from '../../types/Page';
import { type DocumentHandle } from '../core/handles';
import { type PDFDocument } from '../core/PDFDocument';
import { type MovePlace } from './links/movedPlaces';

/** What PDFium does not know of the open document, by number of object or of page. */
export type PendingChanges = {
  /** The ones that were not in the file when it was opened. */
  addedPages: Set<PageId>;
  /** Of the annotations and the fields that the app has drawn. */
  appearances: Map<number, Appearance>;
  /** Those of the added pages, whose file made the viewers draw all the fields again. */
  areFieldsDrawn: boolean;
  /** Copies of pages of the document, with the page they come from. */
  copiedPages: Map<PageId, PageId>;
  /** Only hidden until the document is saved. */
  deletedAnnotations: Set<number>;
  /** How many times the value of a field was changed. */
  fieldChangeCount: number;
  /** What went down on each page, in the order in which it did. */
  moves: Map<PageId, Set<MovePlace>>;
  /** The words that each redaction removes, as phrases. */
  redactions: Set<string[][]>;
  /** The place of each field that was one object with it, once other places were added. */
  splitFields: Map<number, number>;
};

type Appearance = {
  /** On the left, at the bottom, on the right and at the top of the shape, in the rectangle that the file gives. */
  insets?: number[];
  /** Undoing brings the one of the file back. */
  isOriginal: boolean;
  /** What the file draws, if it draws something. */
  original?: DocumentHandle;
};

const pendingChanges = new WeakMap<PDFDocument, PendingChanges>();

export function getPendingChanges(document: PDFDocument): PendingChanges {
  const changes = pendingChanges.get(document) ?? {
    addedPages: new Set(),
    appearances: new Map(),
    areFieldsDrawn: false,
    copiedPages: new Map(),
    deletedAnnotations: new Set(),
    fieldChangeCount: 0,
    moves: new Map(),
    redactions: new Set(),
    splitFields: new Map(),
  };

  pendingChanges.set(document, changes);
  return changes;
}
