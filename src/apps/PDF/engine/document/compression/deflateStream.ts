import { type ObjectFile } from '../saving/ObjectFile';
import { type PDFDictionary } from '../saving/parsePDFValue';
import { readStream } from '../saving/readStream';
import { deflate } from '../saving/writeObjectFile';
import { type NewStream } from './replaceStream';

/** For what is compressed in an old format, or not as much as it could be. */
export async function deflateStream(
  file: ObjectFile,
  number: number,
): Promise<NewStream | undefined> {
  const { length = 0 } = file.getStream(number) ?? {};
  const dictionary = file.get(number) as PDFDictionary;

  // Some programs look for the metadata in the file without inflating it
  if (length === 0 || dictionary.get('Type') === '/Metadata') {
    return undefined;
  }
  const content = await readStream(file, number, true);
  const data = content && (await deflate(content));

  return data && data.length < length
    ? { data, properties: new Map([['Filter', '/FlateDecode']]) }
    : undefined;
}
