import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

/** A page with the name of the format. */
const faPDF = {
  icon: [
    384,
    512,
    [],
    '',
    'M64 0C28.7 0 0 28.7 0 64V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V160H256c-17.7 0-32-14.3-32-32V0zM256 0V128H384zM44 284h50a48 48 0 0 1 0 96h-18v64H44zM76 314v36h16a18 18 0 0 0 0-36zM158 284h42a54 54 0 0 1 54 54v52a54 54 0 0 1-54 54h-42zM190 316v96h10a22 22 0 0 0 22-22v-52a22 22 0 0 0-22-22zM272 284h72v32h-40v34h34v32h-34v62h-32z',
  ],
  iconName: 'pdf',
  prefix: 'fas',
} as unknown as IconDefinition;

export const PDFDescriptor: AppDescriptor = {
  description: 'PDF editor.',
  factory: () => import('./PDF'),
  icon: faPDF,
  iconScale: 0.95,
  name: 'PDF',
};
