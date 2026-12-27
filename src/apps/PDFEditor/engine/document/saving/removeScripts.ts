import { getPage } from './getPage';
import { type ObjectFile } from './ObjectFile';
import { type PDFDictionary } from './parsePDFValue';

/** What the file does by itself when it is opened, shown or filled in. */
export function removeScripts(file: ObjectFile, pages: number[]): void {
  const catalog = file.getDictionary(file.trailer.get('Root'));

  ['AA', 'OpenAction'].forEach((key) => catalog?.delete(key));
  file.getDictionary(catalog?.get('Names'))?.delete('JavaScript');
  file.getDictionary(catalog?.get('AcroForm'))?.delete('XFA');

  for (const number of pages) {
    const page = getPage(file, number);
    page.delete('AA');

    file.getArray(page.get('Annots'))?.forEach((annotation) => {
      const visitedHolders = new Set<PDFDictionary>();
      let holder = file.getDictionary(annotation);

      // Up to the field that the annotation is a place of
      while (holder && !visitedHolders.has(holder)) {
        visitedHolders.add(holder);
        ['A', 'AA'].forEach((key) => holder?.delete(key));
        holder = file.getDictionary(holder.get('Parent'));
      }
    });
  }
}
