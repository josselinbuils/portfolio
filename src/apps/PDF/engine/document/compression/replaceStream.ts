import { type ObjectFile } from '../saving/ObjectFile';
import { type PDFDictionary } from '../saving/parsePDFValue';

/** Another way to write the content of a stream. */
export type NewStream = {
  data: Uint8Array;
  /** What tells how to read it. */
  properties: PDFDictionary;
};

const PICTURE_KEYS = [
  'Alternates',
  'BitsPerComponent',
  'ColorSpace',
  'Decode',
  'Height',
  'Width',
];

/** With the same properties, but those of its former content. */
export function replaceStream(
  file: ObjectFile,
  number: number,
  { data, properties }: NewStream,
  newNumber = number,
): void {
  const dictionary: PDFDictionary = new Map(
    file.getDictionary(file.get(number)),
  );

  [
    'DecodeParms',
    ...(properties.has('ColorSpace') ? PICTURE_KEYS : []),
  ].forEach((key) => dictionary.delete(key));
  properties.forEach((value, key) => dictionary.set(key, value));
  file.set(newNumber, dictionary, data);
}
