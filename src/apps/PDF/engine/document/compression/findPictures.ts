import { getUsedNumbers } from '../saving/getUsedNumbers';
import { type ObjectFile } from '../saving/ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from '../saving/parsePDFValue';

/** A picture of the file that can be written again. */
export type Picture = {
  height: number;
  /** It is the transparency of others. */
  isMask: boolean;
  number: number;
  width: number;
};

const DEVICE_COLORS = ['/DeviceCMYK', '/DeviceGray', '/DeviceRGB'];
/** The computer would run out of memory with more. */
const MAX_PIXELS = 100_000_000;
/** In bytes. The headers of a JPEG alone take a third of it. */
const MIN_SIZE = 2048;

/** Without those in black and white, whose own compression is better, and those with a transparency that depends on their exact colors. */
export function findPictures(file: ObjectFile): Picture[] {
  const numbers = [...getUsedNumbers(file, [file.trailer])];
  const dictionaries = new Map<number, PDFDictionary>();
  /** The numbers of the masks that must keep the size of their picture. */
  const boundNumbers = new Set<number>();
  const masks = new Set<number>();

  for (const number of numbers) {
    const dictionary =
      file.getStream(number) && file.getDictionary(new PDFReference(number));

    if (dictionary?.get('Subtype') === '/Image') {
      const mask = dictionary.get('SMask');
      dictionaries.set(number, dictionary);

      if (mask instanceof PDFReference) {
        masks.add(mask.number);

        // The colors are already mixed with the ones of the mask
        if (file.getDictionary(mask)?.has('Matte')) {
          boundNumbers.add(number).add(mask.number);
        }
      }
    }
  }
  return [...dictionaries].flatMap(([number, dictionary]) => {
    const height = Number(file.resolve(dictionary.get('Height')));
    const width = Number(file.resolve(dictionary.get('Width')));

    return !boundNumbers.has(number) &&
      (file.getStream(number)?.length ?? 0) >= MIN_SIZE &&
      width * height <= MAX_PIXELS &&
      canBeRead(file, dictionary)
      ? [{ height, isMask: masks.has(number), number, width }]
      : [];
  });
}

function canBeRead(file: ObjectFile, dictionary: PDFDictionary): boolean {
  const get = (key: string): PDFValue | undefined =>
    file.resolve(dictionary.get(key));
  const colors = get('ColorSpace');
  const filter = [get('Filter') ?? []].flat().at(-1);

  return (
    get('BitsPerComponent') !== '1' &&
    get('ImageMask') !== 'true' &&
    !Array.isArray(get('Mask')) &&
    Number(get('SMaskInData') ?? 0) === 0 &&
    // The other names are those of the resources of a page
    (typeof colors === 'string'
      ? DEVICE_COLORS.includes(colors)
      : colors !== undefined || file.resolve(filter) === '/JPXDecode')
  );
}
