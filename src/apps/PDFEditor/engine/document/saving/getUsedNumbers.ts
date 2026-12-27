import { type ObjectFile } from './ObjectFile';
import { PDFReference, type PDFValue } from './parsePDFValue';

/** Skips the texts, which can hold anything. */
const REFERENCE = /\((?:[^\\()]+|\\[^])*\)|(\d+) \d+ R\b/g;

/** The numbers of the objects that some values lead to. */
export function getUsedNumbers(
  file: ObjectFile,
  start: PDFValue[],
): Set<number> {
  const usedNumbers = new Set<number>();
  const values: (PDFValue | undefined)[] = [...start];

  while (values.length > 0) {
    const value = values.pop();

    if (value instanceof PDFReference) {
      const { number } = value;

      if (!usedNumbers.has(number)) {
        const source = file.getSource(number);

        if (source !== undefined) {
          usedNumbers.add(number);

          for (const [, reference] of source.matchAll(REFERENCE)) {
            if (reference) {
              values.push(new PDFReference(Number(reference)));
            }
          }
        } else if (file.get(number) !== undefined) {
          usedNumbers.add(number);
          values.push(file.get(number));
        }
      }
    } else if (value !== undefined && typeof value !== 'string') {
      value.forEach((item: PDFValue) => values.push(item));
    }
  }
  return usedNumbers;
}
