import { type FileSource } from './FileSource';
import { type DocumentHandle } from './handles';
import { type Pdfium } from './loadPdfium';

export type LoadedFile = {
  /** What was read from it cannot be used any more. */
  close: () => void;
  handle: DocumentHandle;
};

const ERROR_PASSWORD = 4;
const ERROR_SECURITY = 5;

let nextKey = 1;

/** Gives nothing when the file asks for a password, or for another one. */
export function loadFile(
  pdfium: Pdfium,
  source: FileSource,
  password?: string,
): LoadedFile | undefined {
  const { close, handle } = loadSource(pdfium, source, password);

  // A damaged file can have no page left
  if (handle && pdfium.FPDF_GetPageCount(handle) > 0) {
    return { close, handle };
  }
  const error = handle ? 0 : pdfium.FPDF_GetLastError();
  close();

  if (error === ERROR_PASSWORD) {
    return undefined;
  }
  throw new Error(
    error === ERROR_SECURITY
      ? 'This file is protected in a way that the app cannot open.'
      : 'This file is not a PDF, or it is too damaged to be opened.',
  );
}

/** The handle is 0 when the file cannot be opened. */
export function loadSource(
  pdfium: Pdfium,
  source: FileSource,
  password = '',
): { close: () => void; handle: DocumentHandle | 0 } {
  const key = nextKey++;
  pdfium.sources.set(key, source);

  const handle = pdfium.withMemory((allocator) =>
    pdfium.FPDF_LoadCustomDocument(
      allocator.ints([source.size, pdfium.fileReader, key]),
      allocator.utf8(password),
    ),
  );

  return {
    close: () => {
      if (handle) {
        pdfium.FPDF_CloseDocument(handle);
      }
      pdfium.sources.delete(key);
    },
    handle,
  };
}
