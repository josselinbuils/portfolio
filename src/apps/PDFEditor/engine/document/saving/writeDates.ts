import { type Engine } from '../../core/Engine';
import { formatPDFDate } from '../formatPDFDate';
import { fromLatin1, toLatin1 } from './latin1';

/** As XMP, an element or an attribute. */
const METADATA_DATE =
  /(<xmp:(?:MetadataDate|ModifyDate)>|\bxmp:(?:MetadataDate|ModifyDate)=["'])[^<"']*/g;

/** Tells when the document was changed, in both places where a file has it. */
export function writeDates({ document: { handle }, pdfium }: Engine): void {
  const date = new Date();
  const size = pdfium.EPDFCatalog_GetMetadata(handle, 0, 0);

  pdfium.withMemory((allocator) => {
    pdfium.EPDF_SetMetaText(
      handle,
      allocator.utf8('ModDate'),
      allocator.utf16(formatPDFDate(date)),
    );
    if (size > 0) {
      const buffer = allocator.empty(size);
      pdfium.EPDFCatalog_GetMetadata(handle, buffer, size);
      const metadata = toLatin1(pdfium.readBytes(buffer, size)).replace(
        METADATA_DATE,
        `$1${date.toISOString()}`,
      );
      pdfium.EPDFCatalog_SetMetadata(
        handle,
        allocator.bytes(fromLatin1(metadata)),
        metadata.length,
      );
    }
  });
}
