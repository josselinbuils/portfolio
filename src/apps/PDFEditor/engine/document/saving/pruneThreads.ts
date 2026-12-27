import { getPage } from './getPage';
import { keepItems } from './keepItems';
import { type ObjectFile } from './ObjectFile';
import { type PDFDictionary, PDFReference } from './parsePDFValue';

/** Removes the articles, which are read from place to place, that go through removed pages. */
export function pruneThreads(
  file: ObjectFile,
  catalog: PDFDictionary,
  pages: number[],
  removedPages: Set<number>,
): void {
  const removedPlaces = new Set<PDFDictionary | undefined>();

  keepItems(file.getArray(catalog.get('Threads')) ?? [], (thread) => {
    const places = new Set<PDFDictionary>();
    let place = file.getDictionary(file.getDictionary(thread)?.get('F'));

    while (place && !places.has(place)) {
      places.add(place);
      place = file.getDictionary(place.get('N'));
    }
    const isRemoved = [...places].some((item) => {
      const page = item.get('P');
      return page instanceof PDFReference && removedPages.has(page.number);
    });

    if (isRemoved) {
      places.forEach((item) => removedPlaces.add(item));
    }
    return !isRemoved;
  });

  for (const number of pages) {
    keepItems(
      file.getArray(getPage(file, number).get('B')) ?? [],
      (place) => !removedPlaces.has(file.getDictionary(place)),
    );
  }
}
