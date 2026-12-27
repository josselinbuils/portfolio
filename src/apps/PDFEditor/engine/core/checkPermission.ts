import { type Permissions } from '../../types/Document';
import { type Engine } from './Engine';
import { readPermissions } from './readPermissions';

/** To call before anything is changed. */
export function checkPermission(
  { document, pdfium }: Engine,
  permission: keyof Permissions,
): void {
  if (!readPermissions(pdfium, document.handle)[permission]) {
    throw new Error(
      'The author of this file does not allow this without their password.',
    );
  }
}
