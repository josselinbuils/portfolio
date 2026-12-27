import { faFilePdf } from '@fortawesome/free-regular-svg-icons/faFilePdf';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const PDFDescriptor: AppDescriptor = {
  description: 'PDF editor.',
  factory: () => import('./PDF'),
  icon: faFilePdf,
  iconScale: 0.85,
  name: 'PDF',
};
