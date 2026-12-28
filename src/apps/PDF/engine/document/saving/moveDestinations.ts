import { type MovePlace } from '../links/movedPlaces';
import { getPage } from './getPage';
import { type ObjectFile } from './ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';
import { pruneTree } from './pruneTree';

/** Of the numbers that are changed. */
const DECIMALS = 3;
/** Where each kind of view has its places: from the left, then from the bottom. */
const PLACE_INDEXES: Partial<Record<string, [x: number[], y: number[]]>> = {
  '/FitBH': [[], [2]],
  '/FitH': [[], [2]],
  '/FitR': [
    [2, 4],
    [5, 3],
  ],
  '/XYZ': [[2], [3]],
};

/** Takes the outline, the links and the named places to what has moved on some pages, known by the numbers of their objects. */
export function moveDestinations(
  file: ObjectFile,
  catalog: PDFDictionary,
  pages: number[],
  moves: Map<number, MovePlace>,
): void {
  const visited = new Set<PDFValue>();
  /** An array, that can be in a dictionary. What a name leads to is moved with the named places. */
  const move = (value?: PDFValue) => {
    const destination =
      file.getArray(value) ??
      file.getArray(file.getDictionary(value)?.get('D'));

    if (destination && !visited.has(destination)) {
      visited.add(destination);
      moveDestination(destination, moves);
    }
  };
  /** Of a link or of a bookmark. */
  const moveTarget = (holder?: PDFDictionary) => {
    const action = file.getDictionary(holder?.get('A'));

    move(holder?.get('Dest'));

    if (action?.get('S') === '/GoTo') {
      move(action);
    }
  };
  const names = file.getDictionary(catalog.get('Names'));
  const bookmarks = new Set([file.getDictionary(catalog.get('Outlines'))]);

  // The set grows while it is read, and never holds the same one twice
  for (const bookmark of bookmarks) {
    if (bookmark) {
      moveTarget(bookmark);
      bookmarks.add(file.getDictionary(bookmark.get('First')));
      bookmarks.add(file.getDictionary(bookmark.get('Next')));
    }
  }
  for (const page of pages) {
    file
      .getArray(getPage(file, page).get('Annots'))
      ?.forEach((annotation) => moveTarget(file.getDictionary(annotation)));
  }
  file.getDictionary(catalog.get('Dests'))?.forEach(move);
  // Only reads the tree
  pruneTree(file, file.getDictionary(names?.get('Dests')), 'Names', (value) => {
    move(value);
    return false;
  });
  move(catalog.get('OpenAction'));
}

function moveDestination(
  destination: PDFValue[],
  moves: Map<number, MovePlace>,
): void {
  const [page, view] = destination;
  const movePlace =
    page instanceof PDFReference ? moves.get(page.number) : undefined;
  const [xIndexes, yIndexes] = (typeof view === 'string' &&
    PLACE_INDEXES[view]) || [[], []];
  /** Nothing when it is left out, or null. */
  const read = (index: number) => {
    const text = destination.at(index);
    const value = typeof text === 'string' ? Number.parseFloat(text) : NaN;

    return Number.isNaN(value) ? undefined : value;
  };
  const y = yIndexes.map(read).at(0);

  if (!movePlace || y === undefined) {
    return;
  }
  const x = xIndexes.map(read).at(0);
  const place = movePlace({ x, y });
  const add = (indexes: number[], distance: number) =>
    indexes.forEach((index) => {
      const value = read(index);

      if (value !== undefined && distance !== 0) {
        destination[index] = String(
          Number((value + distance).toFixed(DECIMALS)),
        );
      }
    });

  add(xIndexes, (place.x ?? 0) - (x ?? 0));
  add(yIndexes, place.y - y);
}
