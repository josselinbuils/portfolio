import { type FieldId } from '../../../types/FormField';
import { type Engine } from '../../core/Engine';

export const NAME_ERROR = 'This name cannot be given to a field.';

/** The last part of its name, which can hold those of the fields it is in. */
export function readPartialName(
  { document, pdfium }: Engine,
  id: FieldId,
): string {
  return pdfium.readText('utf-16le', (buffer, size) =>
    pdfium.EPDFForm_GetFieldPartialName(document.handle, id, buffer, size),
  );
}

/** Changes the last part of its name. */
export function renameField(
  { document, pdfium }: Engine,
  id: FieldId,
  name: string,
): void {
  const isRenamed = pdfium.withMemory((allocator) =>
    pdfium.EPDFForm_SetFieldName(document.handle, id, allocator.utf16(name)),
  );

  if (!isRenamed) {
    throw new Error(NAME_ERROR);
  }
}
