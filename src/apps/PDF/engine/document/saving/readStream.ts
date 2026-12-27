import {
  decode85,
  decodeHex,
  decodeLZW,
  decodeRunLength,
  inflate,
} from './decoders';
import { toLatin1 } from './latin1';
import { type ObjectFile } from './ObjectFile';
import { type PDFDictionary, PDFReference } from './parsePDFValue';

const END_OF_LINE = new Set([10, 13]);

/** The content of a stream, or nothing when it is compressed in a way only made for pictures, or damaged if it must be whole. */
export async function readStream(
  file: ObjectFile,
  number: number,
  mustBeWhole = false,
): Promise<Uint8Array | undefined> {
  const dictionary = file.getDictionary(new PDFReference(number));
  const filters = [file.resolve(dictionary?.get('Filter')) ?? []].flat();
  const parameters = [
    file.resolve(dictionary?.get('DecodeParms')) ?? [],
  ].flat();
  let data = file.getStream(number);

  for (const [index, filter] of filters.entries()) {
    data =
      data &&
      (await decode(
        data,
        file.resolve(filter) as string,
        file.getDictionary(parameters[index]),
        mustBeWhole,
      ));
  }
  return data;
}

async function decode(
  data: Uint8Array,
  filter: string,
  parameters: PDFDictionary | undefined,
  mustBeWhole: boolean,
): Promise<Uint8Array | undefined> {
  if (Number(parameters?.get('Predictor') ?? 1) > 1) {
    return undefined;
  }
  switch (filter) {
    case '/A85':
    case '/ASCII85Decode':
      return decode85(toLatin1(data));

    case '/AHx':
    case '/ASCIIHexDecode':
      return decodeHex(toLatin1(data));

    // PDFium has already decrypted it
    case '/Crypt':
      return data;

    case '/Fl':
    case '/FlateDecode':
      return inflateStream(data, mustBeWhole);

    case '/LZW':
    case '/LZWDecode':
      return decodeLZW(data, parameters?.get('EarlyChange') !== '0');

    case '/RL':
    case '/RunLengthDecode':
      return decodeRunLength(data);
  }
}

async function inflateStream(
  data: Uint8Array,
  mustBeWhole: boolean,
): Promise<Uint8Array | undefined> {
  const { bytes, isWhole } = await inflate(data);

  if (isWhole) {
    return bytes;
  }
  // An end of line that is not part of it often follows the data
  let end = data.length;

  while (end > 0 && END_OF_LINE.has(data[end - 1])) {
    end--;
  }
  const { bytes: otherBytes, isWhole: isOtherWhole } = await inflate(
    data.subarray(0, end),
  );

  if (mustBeWhole && !isOtherWhole) {
    return undefined;
  }
  return otherBytes.length > bytes.length ? otherBytes : bytes;
}
