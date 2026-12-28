import { type PageId } from '../../../types/Page';
import { type PDFDocument } from '../../core/PDFDocument';
import { getPendingChanges } from '../getPendingChanges';

/** Gives where a place of a page is once what is there has moved. */
export type MovePlace = (place: Place) => Place;

/** In the space of the page. Most links also give how far it is along the lines. */
export type Place = { x?: number; y: number };

/** The outline and the links of the open document lead to the places of the file: gives where these are now. */
export function getMovedPlace(
  document: PDFDocument,
  pageId: PageId,
  place: Place,
): Place {
  return [...(getPendingChanges(document).moves.get(pageId) ?? [])].reduce(
    (moved, move) => move(moved),
    place,
  );
}

/** Keeps a move, or forgets it once what it moved is back at its place. */
export function setMove(
  document: PDFDocument,
  pageId: PageId,
  move: MovePlace,
  isMoved: boolean,
): void {
  const { moves } = getPendingChanges(document);
  const pageMoves = moves.get(pageId) ?? new Set();

  if (isMoved) {
    moves.set(pageId, pageMoves.add(move));
  } else if (pageMoves.delete(move) && pageMoves.size === 0) {
    moves.delete(pageId);
  }
}
