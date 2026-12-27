import { type PagePicture } from '../../../types/Page';
import { drawPage } from '../../core/drawPage';
import { FileSource } from '../../core/FileSource';
import { LoadedPage } from '../../core/LoadedPage';
import { loadFile } from '../../core/loadFile';
import { type Pdfium } from '../../core/loadPdfium';
import { fromLatin1 } from '../saving/latin1';
import { type ObjectFile } from '../saving/ObjectFile';
import { PDFReference, type PDFValue } from '../saving/parsePDFValue';
import { deflate } from '../saving/writeObjectFile';
import { type Picture } from './findPictures';
import { type NewStream } from './replaceStream';
import { writeSmallFile } from './writeSmallFile';

export type EncodeJpeg = (
  picture: Pixels,
  quality: number,
) => Promise<Uint8Array<ArrayBuffer>>;

type Pixels = PagePicture<Uint8ClampedArray<ArrayBuffer>>;

/** Below it, a picture is not worth the loss. */
const MIN_GAIN = 0.1;
/** The keys of a picture that tell how to read its data. */
const PIXEL_KEYS = [
  'BitsPerComponent',
  'ColorSpace',
  'Decode',
  'DecodeParms',
  'Filter',
  'Height',
  'Width',
];

/** Gives nothing when the picture cannot be read, or would not be lighter. */
export async function shrinkPicture(
  pdfium: Pdfium,
  file: ObjectFile,
  { isMask, number }: Picture,
  { height, width }: { height: number; width: number },
  quality: number,
  encodeJpeg: EncodeJpeg,
): Promise<NewStream | undefined> {
  const picture = await drawPicture(pdfium, file, number, height, width);

  if (!picture) {
    return undefined;
  }
  const data = isMask
    ? await deflate(predictLines(picture))
    : await encodeJpeg(picture, quality);
  const { length = 0 } = file.getStream(number) ?? {};

  return data.length <= length * (1 - MIN_GAIN)
    ? {
        data,
        properties: new Map<string, PDFValue>([
          ['BitsPerComponent', '8'],
          ['ColorSpace', isMask ? '/DeviceGray' : '/DeviceRGB'],
          ['Filter', isMask ? '/FlateDecode' : '/DCTDecode'],
          ['Height', String(height)],
          ['Width', String(width)],
          ...(isMask
            ? ([
                [
                  'DecodeParms',
                  new Map([
                    ['Columns', String(width)],
                    ['Predictor', '12'],
                  ]),
                ],
              ] as const)
            : []),
        ]),
      }
    : undefined;
}

/** PDFium reads any kind of picture, and makes it smaller, when it is alone on a page of this size. */
async function drawPicture(
  pdfium: Pdfium,
  file: ObjectFile,
  number: number,
  height: number,
  width: number,
): Promise<Pixels | undefined> {
  const dictionary = file.getDictionary(new PDFReference(number));
  const size = [String(width), String(height)];
  const picture = file.add(
    new Map<string, PDFValue>([
      ['Subtype', '/Image'],
      ...PIXEL_KEYS.flatMap((key): [string, PDFValue][] => {
        const value = dictionary?.get(key);
        return value === undefined ? [] : [[key, value]];
      }),
    ]),
    file.getStream(number),
  );
  // The background is seen where the picture cannot be read
  const content = file.add(
    new Map(),
    fromLatin1(
      `1 0 1 rg 0 0 ${size.join(' ')} re f ${width} 0 0 ${height} 0 0 cm /P Do`,
    ),
  );
  const bytes = await writeSmallFile(
    file,
    new Map(),
    new Map<string, PDFValue>([
      ['Contents', content],
      ['MediaBox', ['0', '0', ...size]],
      ['Resources', new Map([['XObject', new Map([['P', picture]])]])],
      ['Type', '/Page'],
    ]),
  );
  const pictureFile = loadFile(pdfium, new FileSource(bytes));

  if (!pictureFile) {
    return undefined;
  }
  const loadedPage = new LoadedPage(pdfium, pictureFile.handle, 0);

  try {
    const drawing = drawPage(pdfium, loadedPage, 1);
    return hasOnlyBackground(drawing.pixels) ? undefined : drawing;
  } finally {
    loadedPage.close();
    pictureFile.close();
  }
}

function hasOnlyBackground(pixels: Uint8ClampedArray): boolean {
  return pixels.every((value, index) => value === (index % 4 === 1 ? 0 : 255));
}

/** Of the first color of each pixel, as differences with the line above. */
function predictLines({
  height,
  pixels,
  width,
}: Pixels): Uint8Array<ArrayBuffer> {
  const lineSize = width + 1;
  const lines = new Uint8Array(lineSize * height);

  for (let row = 0; row < height; row++) {
    lines[row * lineSize] = 2;

    for (let column = 0; column < width; column++) {
      const index = (row * width + column) * 4;

      lines[row * lineSize + 1 + column] =
        pixels[index] - (row > 0 ? pixels[index - width * 4] : 0);
    }
  }
  return lines;
}
