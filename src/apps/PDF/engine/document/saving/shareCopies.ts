import { getPage, getPageValue } from './getPage';
import { type ObjectFile } from './ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';

/** Of an annotation: what it looks like, its resources and its pictures. */
const APPEARANCE_KEYS = ['AP', 'DR', 'MK'];
/** What a copy has of its own. */
const OWN_KEYS = ['Annots', 'B', 'Parent'];

export function isSameData(a?: Uint8Array, b?: Uint8Array): boolean {
  return (
    a === b ||
    (a?.length === b?.length &&
      !!a?.every((byte, index) => byte === b?.[index]))
  );
}

/**
 * PDFium copies the fonts and the pictures of a page with it, and what its
 * annotations look like: what is still the same becomes the one of the original.
 */
export function shareCopies(
  file: ObjectFile,
  form: PDFDictionary | undefined,
  copiedPages: [copy: number, original: number][],
): void {
  const isSame = createComparison(file);

  /** Down to the entries of each kind of resource. */
  const share = (from?: PDFValue, to?: PDFValue, depth = 0): void => {
    const source = file.getDictionary(from);
    const target = file.getDictionary(to);

    if (source && target) {
      for (const [key, value] of target) {
        const sourceValue = source.get(key);

        if (sourceValue !== undefined && isSame(value, sourceValue)) {
          target.set(key, sourceValue);
        } else if (depth < 1) {
          share(sourceValue, value, depth + 1);
        }
      }
    }
  };

  for (const [copy, original] of copiedPages) {
    const copyPage = getPage(file, copy);
    const originalPage = getPage(file, original);
    const originalAnnotations = file.getArray(originalPage.get('Annots'));

    for (const [key, value] of copyPage) {
      const originalValue = getPageValue(file, originalPage, key);

      if (originalValue === undefined || OWN_KEYS.includes(key)) {
        continue;
      }
      if (isSame(value, originalValue)) {
        copyPage.set(key, originalValue);
      } else {
        share(originalValue, value);
      }
    }
    file.getArray(copyPage.get('Annots'))?.forEach((annotation, index) => {
      for (const key of APPEARANCE_KEYS) {
        share(
          file.getDictionary(originalAnnotations?.[index])?.get(key),
          file.getDictionary(annotation)?.get(key),
        );
      }
    });
  }
  // The fonts of the copied fields have a new name
  const resources = file.getDictionary(form?.get('DR'));
  const fonts = file.getDictionary(resources?.get('Font'));

  for (const [name, font] of fonts ?? []) {
    const originalFont = fonts?.get(name.replace(/_\d+$/, ''));

    if (originalFont && isSame(font, originalFont)) {
      fonts?.set(name, originalFont);
    }
  }
}

/** Compares what the values lead to. */
function createComparison(
  file: ObjectFile,
): (a?: PDFValue, b?: PDFValue) => boolean {
  const comparedPairs = new Map<string, boolean>();

  const isSame = (a?: PDFValue, b?: PDFValue): boolean => {
    if (a instanceof PDFReference && b instanceof PDFReference) {
      const pair = `${a.number} ${b.number}`;

      if (a.number === b.number) {
        return true;
      }
      // Taken as the same while its own content is compared, which can lead back to it
      if (!comparedPairs.has(pair)) {
        comparedPairs.set(pair, true);
        comparedPairs.set(
          pair,
          isSame(file.get(a.number), file.get(b.number)) &&
            isSameData(file.getStream(a.number), file.getStream(b.number)),
        );
      }
      return comparedPairs.get(pair) as boolean;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      return (
        a.length === b.length &&
        a.every((item, index) => isSame(item, b[index]))
      );
    }
    if (a instanceof Map && b instanceof Map) {
      return (
        a.size === b.size &&
        [...a].every(([key, item]) => b.has(key) && isSame(item, b.get(key)))
      );
    }
    return a === b;
  };

  return isSame;
}
