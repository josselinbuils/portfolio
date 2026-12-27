import { type DocumentHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { withForm } from '../forms/withForm';

/** Two fields with the same name are the same field: the ones of the pages to add take a free name. */
export function renameFields(
  pdfium: Pdfium,
  source: DocumentHandle,
  pages: number[],
  target: DocumentHandle,
): void {
  const fields = pdfium.withMemory((allocator) => {
    const indexes = allocator.ints(pages);
    const count = pdfium.EPDFDoc_GetImportFieldRoots(
      source,
      indexes,
      pages.length,
      0,
      0,
    );
    const buffer = allocator.empty(4 * count);
    pdfium.EPDFDoc_GetImportFieldRoots(
      source,
      indexes,
      pages.length,
      buffer,
      count,
    );
    return pdfium.readInts(buffer, count);
  });

  if (fields.length === 0) {
    return;
  }
  const takenNames = getTopNames(pdfium, target);

  for (const field of fields) {
    const name = pdfium.readText('utf-16le', (buffer, size) =>
      pdfium.EPDFForm_GetFieldPartialName(source, field, buffer, size),
    );
    let freeName = name;

    for (let index = 2; takenNames.has(freeName); index++) {
      freeName = `${name}_${index}`;
    }
    if (freeName !== name) {
      pdfium.withMemory((allocator) =>
        pdfium.EPDFForm_SetFieldName(source, field, allocator.utf16(freeName)),
      );
    }
    takenNames.add(freeName);
  }
}

function getTopNames(pdfium: Pdfium, document: DocumentHandle): Set<string> {
  const names = withForm(pdfium, document, (form) =>
    Array.from(
      { length: pdfium.EPDFForm_CountFields(form) },
      (_, field) =>
        pdfium
          .readText('utf-16le', (buffer, size) =>
            pdfium.EPDFForm_GetFieldName(form, field, buffer, size),
          )
          .split('.')[0],
    ),
  );

  return new Set(names);
}
