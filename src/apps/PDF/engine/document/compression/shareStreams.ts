import { getUsedNumbers } from '../saving/getUsedNumbers';
import { type ObjectFile } from '../saving/ObjectFile';
import {
  PDFReference,
  type PDFValue,
  writePDFValue,
} from '../saving/parsePDFValue';
import { isSameData } from '../saving/shareCopies';

export function replaceReferences(
  file: ObjectFile,
  replacements: Map<number, PDFReference>,
): void {
  const getReplacement = (value: PDFValue) =>
    value instanceof PDFReference ? replacements.get(value.number) : undefined;

  const visit = (value?: PDFValue): void => {
    if (value instanceof Map || Array.isArray(value)) {
      value.forEach((item: PDFValue, key: number | string) => {
        const replacement = getReplacement(item);

        if (!replacement) {
          visit(item);
        } else if (value instanceof Map) {
          value.set(String(key), replacement);
        } else {
          value[Number(key)] = replacement;
        }
      });
    }
  };

  if (replacements.size > 0) {
    getUsedNumbers(file, [file.trailer]).forEach((number) =>
      visit(file.get(number)),
    );
  }
}

/** Leaves one of the streams that are the same, such as a logo or a font added on each page. */
export function shareStreams(file: ObjectFile): void {
  /** By what tells how to read them. */
  const streams = new Map<string, number[]>();
  const replacements = new Map<number, PDFReference>();

  for (const number of getUsedNumbers(file, [file.trailer])) {
    const data = file.getStream(number);
    const dictionary = file.getDictionary(new PDFReference(number));

    // The contents of the pages have nothing else than a filter and a length
    if (data && dictionary && dictionary.size > 2) {
      const key = writePDFValue(dictionary);
      const numbers = streams.get(key) ?? [];
      const sameNumber = numbers.find((item) =>
        isSameData(file.getStream(item), data),
      );

      if (sameNumber === undefined) {
        streams.set(key, [...numbers, number]);
      } else {
        replacements.set(number, new PDFReference(sameNumber));
      }
    }
  }
  replaceReferences(file, replacements);
}
