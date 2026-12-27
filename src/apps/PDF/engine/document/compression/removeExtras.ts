import {
  type CompressionExtras,
  type CompressionSettings,
} from '../../../types/Document';
import { getUsedNumbers } from '../saving/getUsedNumbers';
import { type ObjectFile } from '../saving/ObjectFile';
import { type PDFDictionary, PDFReference } from '../saving/parsePDFValue';

/** Written by other programs for themselves, and small pictures of the pages that nothing shows. */
const METADATA_KEYS = ['Metadata', 'PieceInfo', 'Thumb'];

/** What can be taken out without changing the pages. */
export function findExtras(
  file: ObjectFile,
): Omit<CompressionExtras, 'hasPictures'> {
  return {
    hasAttachments: getNames(file)?.has('EmbeddedFiles') ?? false,
    hasMetadata: findMetadataHolders(file).next().done === false,
  };
}

export function removeExtras(
  file: ObjectFile,
  {
    areAttachmentsRemoved,
    isMetadataRemoved,
  }: Pick<CompressionSettings, 'areAttachmentsRemoved' | 'isMetadataRemoved'>,
): void {
  if (areAttachmentsRemoved) {
    getNames(file)?.delete('EmbeddedFiles');
    ['AF', 'Collection'].forEach((key) => getCatalog(file)?.delete(key));
  }
  if (isMetadataRemoved) {
    // Title, author and dates
    file.trailer.delete('Info');

    for (const holder of findMetadataHolders(file)) {
      METADATA_KEYS.forEach((key) => holder.delete(key));
    }
  }
}

function* findMetadataHolders(file: ObjectFile): Generator<PDFDictionary> {
  for (const number of getUsedNumbers(file, [file.trailer])) {
    const source = file.getSource(number);

    // Most objects do not have to be read
    if (
      source === undefined ||
      METADATA_KEYS.some((key) => source.includes(`/${key}`))
    ) {
      const holder = file.getDictionary(new PDFReference(number));

      if (holder && METADATA_KEYS.some((key) => holder.has(key))) {
        yield holder;
      }
    }
  }
}

function getCatalog(file: ObjectFile): PDFDictionary | undefined {
  return file.getDictionary(file.trailer.get('Root'));
}

function getNames(file: ObjectFile): PDFDictionary | undefined {
  return file.getDictionary(getCatalog(file)?.get('Names'));
}
