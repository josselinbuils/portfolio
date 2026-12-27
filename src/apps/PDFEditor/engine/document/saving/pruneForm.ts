import { keepItems } from './keepItems';
import { type ObjectFile } from './ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';

/** Of the fields inside one another. What is deeper is not kept. */
const MAX_DEPTH = 300;

/** Removes the fields that have no place left on a page. */
export function pruneForm(
  file: ObjectFile,
  form: PDFDictionary,
  removedAnnotations: Set<number>,
): void {
  const removedFields = new Set<number>();
  const visitedFields = new Set<PDFDictionary>();

  const isRemoved = (value: PDFValue, depth: number): boolean => {
    if (depth > MAX_DEPTH) {
      return true;
    }
    if (!(value instanceof PDFReference)) {
      return false;
    }
    const field = file.getDictionary(value);

    if (removedAnnotations.has(value.number)) {
      return true;
    }
    if (!field || visitedFields.has(field)) {
      return removedFields.has(value.number);
    }
    visitedFields.add(field);
    const kids = file.getArray(field.get('Kids')) ?? [];
    const areKept = kids.map((kid) => !isRemoved(kid, depth + 1));
    const isKept = (_: PDFValue, index: number) => areKept[index] ?? true;

    if (field.get('FT') === '/Btn') {
      // The value of each box to check, at the same place as the box
      keepItems(file.getArray(field.get('Opt')) ?? [], isKept);
    }
    keepItems(kids, isKept);

    if (areKept.length > 0 && kids.length === 0) {
      removedFields.add(value.number);
      return true;
    }
    return false;
  };

  for (const key of ['Fields', 'CO']) {
    keepItems(
      file.getArray(form.get(key)) ?? [],
      (field) => !isRemoved(field, 0),
    );
  }
  removedFields.forEach((number) => file.remove(number));
}
