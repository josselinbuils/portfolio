import { type ObjectFile } from './ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';

/** The page itself if it has this key, or the group of pages it gets it from, with the number of this group. */
export function findHolder(
  file: ObjectFile,
  page: PDFDictionary,
  key: string,
): { node: PDFDictionary; number?: number } | undefined {
  const visitedNodes = new Set<PDFDictionary>();
  let node: PDFDictionary | undefined = page;
  let number: number | undefined;

  while (node && !visitedNodes.has(node)) {
    if (node.has(key)) {
      return { node, number };
    }
    visitedNodes.add(node);
    const parent: PDFValue | undefined = node.get('Parent');
    number = parent instanceof PDFReference ? parent.number : undefined;
    node = file.getDictionary(parent);
  }
}

export function getPage(file: ObjectFile, number: number): PDFDictionary {
  const page = file.get(number);

  if (!(page instanceof Map)) {
    throw new TypeError(`Page ${number} was not found.`);
  }
  return page;
}

/** What a page has itself, or gets from the groups of pages it is in. */
export function getPageValue(
  file: ObjectFile,
  page: PDFDictionary,
  key: string,
): PDFValue | undefined {
  return findHolder(file, page, key)?.node.get(key);
}
