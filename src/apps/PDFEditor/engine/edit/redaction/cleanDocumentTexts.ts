import { type Engine } from '../../core/Engine';
import {
  type Bookmark,
  readBookmarks,
} from '../../document/links/readBookmarks';
import { removePhrases } from './removePhrases';

/** Something that can repeat the text of the pages. */
type DocumentText = {
  value: string;
  write: (value: string) => void;
};

/** Dates have words of their own. */
const DATE_KEY = /Date$/;
/** Texts and attributes of the properties written in XML, without the names of what they are. */
const XML_VALUES =
  /(?<=>)[^<>]+(?=<)|(?<=\s(?!xmlns|xml:|rdf:)[\w:-]+=")[^"]*(?=")/g;
const XML_DATE = /^\s*\d{4}-\d{2}/;

/**
 * Removes some phrases from the title and other properties of the document, and
 * from its outline. Nothing if none repeats them.
 */
export function cleanDocumentTexts(
  engine: Engine,
  phrases: string[][],
): { redo: () => void; undo: () => void } | undefined {
  const changes = [...readProperties(engine), ...readTitles(engine)].flatMap(
    ({ value, write }) => {
      const newValue = removePhrases(value, phrases);
      return newValue === value ? [] : [{ newValue, value, write }];
    },
  );
  const metadata = readMetadata(engine);
  const newMetadata = metadata?.value.replaceAll(XML_VALUES, (value) =>
    XML_DATE.test(value) ? value : removePhrases(value, phrases),
  );

  if (metadata && newMetadata !== undefined && newMetadata !== metadata.value) {
    changes.push({ ...metadata, newValue: newMetadata });
  }
  return changes.length === 0
    ? undefined
    : {
        redo: () => changes.forEach(({ newValue, write }) => write(newValue)),
        undo: () => changes.forEach(({ value, write }) => write(value)),
      };
}

/** The same properties in XML, that many files have too. */
function readMetadata({
  document: { handle },
  pdfium,
}: Engine): DocumentText | undefined {
  const bytes = pdfium.withMemory((allocator) => {
    const size = pdfium.EPDFCatalog_GetMetadata(handle, 0, 0);
    const buffer = allocator.empty(size);

    pdfium.EPDFCatalog_GetMetadata(handle, buffer, size);
    return pdfium.readBytes(buffer, size);
  });

  return bytes.length === 0
    ? undefined
    : {
        value: new TextDecoder().decode(bytes),
        write: (value) =>
          pdfium.withMemory((allocator) => {
            const newBytes = new TextEncoder().encode(value);

            pdfium.EPDFCatalog_SetMetadata(
              handle,
              allocator.bytes(newBytes),
              newBytes.length,
            );
          }),
      };
}

function readProperties({
  document: { handle },
  pdfium,
}: Engine): DocumentText[] {
  const keys = Array.from(
    { length: pdfium.EPDF_GetMetaKeyCount(handle, 0) },
    (_, index) =>
      pdfium.readText('utf-8', (buffer, size) =>
        pdfium.EPDF_GetMetaKeyName(handle, index, 0, buffer, size),
      ),
  );

  return keys
    .filter((key) => !DATE_KEY.test(key))
    .map((key) => ({
      value: pdfium.withMemory((allocator) => {
        const tag = allocator.utf8(key);

        return pdfium.readText('utf-16le', (buffer, size) =>
          pdfium.FPDF_GetMetaText(handle, tag, buffer, size),
        );
      }),
      write: (value) =>
        pdfium.withMemory((allocator) => {
          pdfium.EPDF_SetMetaText(
            handle,
            allocator.utf8(key),
            allocator.utf16(value),
          );
        }),
    }));
}

function readTitles({ document: { handle }, pdfium }: Engine): DocumentText[] {
  const readAll = (bookmarks: Bookmark[]): DocumentText[] =>
    bookmarks.flatMap(({ children, number, title }) => [
      {
        value: title,
        write: (value) =>
          pdfium.withMemory((allocator) => {
            pdfium.EPDFOutline_SetTitle(handle, number, allocator.utf16(value));
          }),
      },
      ...readAll(children),
    ]);

  return readAll(readBookmarks(pdfium, handle));
}
