import { type ObjectFile } from '../saving/ObjectFile';
import { type PDFDictionary, type PDFValue } from '../saving/parsePDFValue';
import { writeObjectFile } from '../saving/writeObjectFile';

/** Another file with this page only, whose objects are added to the ones of the first file. */
export async function writeSmallFile(
  file: ObjectFile,
  trailer: PDFDictionary,
  page?: PDFDictionary,
): Promise<Uint8Array<ArrayBuffer>> {
  const pages = file.add(
    new Map<string, PDFValue>([
      ['Count', page ? '1' : '0'],
      ['Kids', page ? [file.add(page)] : []],
      ['Type', '/Pages'],
    ]),
  );
  page?.set('Parent', pages);
  const catalog = file.add(
    new Map<string, PDFValue>([
      ['Pages', pages],
      ['Type', '/Catalog'],
    ]),
  );
  return writeObjectFile(file, false, new Map([...trailer, ['Root', catalog]]));
}
