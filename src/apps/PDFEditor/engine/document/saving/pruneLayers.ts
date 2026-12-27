import { getUsedNumbers } from './getUsedNumbers';
import { keepItems } from './keepItems';
import { type ObjectFile } from './ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';

/** Removes the layers that nothing uses on these pages, whose names tell what was on the other ones. */
export function pruneLayers(
  file: ObjectFile,
  catalog: PDFDictionary,
  pages: number[],
): void {
  const properties = file.getDictionary(catalog.get('OCProperties'));
  const layers = file.getArray(properties?.get('OCGs')) ?? [];

  if (layers.length === 0) {
    return;
  }
  const usedNumbers = getUsedNumbers(
    file,
    pages.map((page) => new PDFReference(page)),
  );
  const unusedLayers = new Set(
    layers.flatMap((layer) =>
      layer instanceof PDFReference && !usedNumbers.has(layer.number)
        ? [layer.number]
        : [],
    ),
  );
  const isUnused = (value: PDFValue) =>
    value instanceof PDFReference && unusedLayers.has(value.number);
  // The set grows while it is read, and never holds the same one twice
  const values = new Set<PDFValue | undefined>([properties]);

  for (const value of values) {
    if (Array.isArray(value)) {
      keepItems(value, (item) => !isUnused(item));
    }
    if (Array.isArray(value) || value instanceof Map) {
      value.forEach((item: PDFValue) => values.add(file.resolve(item)));
    }
  }
}
