import { keepItems } from './keepItems';
import { type ObjectFile } from './ObjectFile';
import { type PDFDictionary, type PDFValue } from './parsePDFValue';

/** Removes entries from a tree of names or of numbers, the one the keys of the file point to. */
export function pruneTree(
  file: ObjectFile,
  root: PDFDictionary | undefined,
  entriesKey: 'Names' | 'Nums',
  isRemoved: (value: PDFValue) => boolean,
): void {
  const nodes = new Set(root ? [root] : []);

  // The set grows while it is read, and never holds the same one twice
  for (const node of nodes) {
    const entries = file.getArray(node.get(entriesKey));

    if (entries) {
      // Each key comes before its value
      keepItems(entries, (_, index) => !isRemoved(entries[index | 1]));
    }
    file.getArray(node.get('Kids'))?.forEach((kid) => {
      const child = file.getDictionary(kid);

      if (child) {
        nodes.add(child);
      }
    });
  }
}
