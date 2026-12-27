import { type DocumentHandle, type FormHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

/** Reads the form of a document as it is now, if it has one. */
export function withForm<Result>(
  pdfium: Pdfium,
  document: DocumentHandle,
  callback: (form: FormHandle) => Result,
): Result | undefined {
  const form = pdfium.EPDFForm_LoadModel(document);

  if (!form) {
    return undefined;
  }
  try {
    return callback(form);
  } finally {
    pdfium.EPDFForm_CloseModel(form);
  }
}
