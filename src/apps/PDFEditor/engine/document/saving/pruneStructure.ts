import { keepItems } from './keepItems';
import { type ObjectFile } from './ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';
import { pruneTree } from './pruneTree';

/** Of the elements inside one another. What is deeper is not kept. */
const MAX_DEPTH = 300;
/** What repeats the text of an element, which can hold that of a removed page. */
const TEXT_KEYS = ['ActualText', 'Alt', 'E', 'T'];

/** Removes the tags that only describe removed pages or annotations. */
export function pruneStructure(
  file: ObjectFile,
  root: PDFDictionary,
  removedPages: Set<number>,
  removedAnnotations: Set<number>,
): void {
  /** Whether each element that was read is removed. */
  const elements = new Map<PDFDictionary, boolean>();
  const removedElements = new Set<number>();
  const isIn = (numbers: Set<number>, value?: PDFValue) =>
    value instanceof PDFReference && numbers.has(value.number);

  /** Of a part of an element: another element, or something of a page. */
  const isPartRemoved = (
    part: PDFValue,
    page: PDFValue | undefined,
    depth: number,
  ): boolean => {
    const dictionary = file.getDictionary(part);

    if (!dictionary) {
      return isIn(removedPages, page);
    }
    const type = dictionary.get('Type');

    if (type === '/MCR' || type === '/OBJR') {
      return (
        isIn(removedAnnotations, dictionary.get('Obj')) ||
        isIn(removedPages, dictionary.get('Pg') ?? page)
      );
    }
    if (!isElementRemoved(dictionary, page, depth)) {
      return false;
    }
    if (part instanceof PDFReference) {
      removedElements.add(part.number);
    }
    return true;
  };

  const isElementRemoved = (
    element: PDFDictionary,
    parentPage: PDFValue | undefined,
    depth: number,
  ): boolean => {
    const isKnown = elements.get(element);

    if (isKnown !== undefined) {
      return isKnown;
    }
    elements.set(element, depth > MAX_DEPTH);
    const page = element.get('Pg') ?? parentPage;
    const content = element.get('K');

    if (depth > MAX_DEPTH) {
      return true;
    }
    if (content !== undefined) {
      const parts = file.getArray(content) ?? [content];
      const partCount = parts.length;
      keepItems(parts, (part) => !isPartRemoved(part, page, depth + 1));

      if (parts.length < partCount) {
        element.set('K', parts);
        TEXT_KEYS.forEach((key) => element.delete(key));
      }
      elements.set(element, partCount > 0 && parts.length === 0);
    } else if (element !== root) {
      elements.set(element, isIn(removedPages, page));
    }
    if (isIn(removedPages, element.get('Pg'))) {
      element.delete('Pg');
    }
    return elements.get(element) as boolean;
  };

  isElementRemoved(root, undefined, 0);

  /** The trees can hold elements that the root does not lead to. */
  const isEntryRemoved = (value: PDFValue) => {
    const entry = file.getArray(value) ?? [value];

    entry.forEach((element, index) => {
      if (file.getDictionary(element) && isPartRemoved(element, undefined, 0)) {
        entry[index] = 'null';
      }
    });
    return entry.every((element) => element === 'null');
  };
  pruneTree(
    file,
    file.getDictionary(root.get('ParentTree')),
    'Nums',
    isEntryRemoved,
  );
  pruneTree(
    file,
    file.getDictionary(root.get('IDTree')),
    'Names',
    isEntryRemoved,
  );
  removedElements.forEach((number) => file.remove(number));
}
