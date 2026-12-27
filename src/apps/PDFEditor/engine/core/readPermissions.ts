import { type Permissions } from '../../types/Document';
import { type DocumentHandle } from './handles';
import { type Pdfium } from './loadPdfium';

const PERMISSIONS = {
  annotate: 1 << 5,
  assemble: 1 << 10,
  copy: 1 << 4,
  edit: 1 << 3,
  fillForms: 1 << 8,
  print: 1 << 2,
};

export function readPermissions(
  pdfium: Pdfium,
  document: DocumentHandle,
): Permissions {
  const permissions = pdfium.FPDF_GetDocPermissions(document);
  const isAllowed = (permission: number) => (permissions & permission) !== 0;

  return {
    canAnnotate: isAllowed(PERMISSIONS.annotate),
    // The oldest protection has no permission of its own for the pages
    canAssemble: isAllowed(
      pdfium.FPDF_GetSecurityHandlerRevision(document) === 2
        ? PERMISSIONS.edit
        : PERMISSIONS.assemble,
    ),
    canCopy: isAllowed(PERMISSIONS.copy),
    canEdit: isAllowed(PERMISSIONS.edit),
    canFillForms: isAllowed(PERMISSIONS.fillForms | PERMISSIONS.annotate),
    canPrint: isAllowed(PERMISSIONS.print),
  };
}
