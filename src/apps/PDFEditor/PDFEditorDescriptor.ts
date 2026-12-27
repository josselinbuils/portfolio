import { faFilePdf } from '@fortawesome/free-regular-svg-icons/faFilePdf';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const PDFEditorDescriptor: AppDescriptor = {
  description: 'PDF editor.',
  factory: () => import('./PDFEditor'),
  icon: faFilePdf,
  iconScale: 0.85,
  name: 'PDFEditor',
};
