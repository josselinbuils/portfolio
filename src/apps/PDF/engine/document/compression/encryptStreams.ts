import { FileSource } from '../../core/FileSource';
import { loadSource } from '../../core/loadFile';
import { type Pdfium } from '../../core/loadPdfium';
import { writeDocument } from '../saving/buildFile';
import { getUsedNumbers } from '../saving/getUsedNumbers';
import { ObjectFile } from '../saving/ObjectFile';
import { PDFReference, type PDFValue } from '../saving/parsePDFValue';
import { writeSmallFile } from './writeSmallFile';

export type EncryptedStream = {
  data: Uint8Array;
  /** Added by PDFium. */
  filter: PDFValue;
  /** The only object of the file where it can be read. */
  number: number;
};

/**
 * Only PDFium knows the key of a protected file, which changes with the number
 * of each object. It uses it for what is attached to a small file with the same
 * protection, whose new objects have numbers that are free in the whole file.
 * The result is in the order of the streams.
 */
export async function encryptStreams(
  pdfium: Pdfium,
  file: ObjectFile,
  password: string | undefined,
  streams: Uint8Array[],
): Promise<EncryptedStream[]> {
  const trailer = new Map(file.trailer);
  trailer.delete('Info');

  const { close, handle } = loadSource(
    pdfium,
    new FileSource(await writeSmallFile(file, trailer)),
    password,
  );

  try {
    if (!handle) {
      throw new TypeError('The protection of the file cannot be used.');
    }
    streams.forEach((stream, index) =>
      pdfium.withMemory((allocator) =>
        pdfium.FPDFAttachment_SetFile(
          pdfium.FPDFDoc_AddAttachment(handle, allocator.utf16(String(index))),
          handle,
          allocator.bytes(stream),
          stream.length,
        ),
      ),
    );
    const encryptedFile = new ObjectFile(writeDocument(pdfium, handle));

    return [...getUsedNumbers(encryptedFile, [encryptedFile.trailer])]
      .sort((a, b) => a - b)
      .flatMap((number) => {
        const data = encryptedFile.getStream(number);
        const filter = encryptedFile
          .getDictionary(new PDFReference(number))
          ?.get('Filter');

        return data ? [{ data, filter: filter ?? [], number }] : [];
      });
  } finally {
    close();
  }
}
