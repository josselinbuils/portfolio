import { faTable } from '@fortawesome/free-solid-svg-icons/faTable';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const SheetDescriptor: AppDescriptor = {
  acceptsTarget: true,
  description: 'Spreadsheet editor.',
  factory: () => import('./Sheet'),
  icon: faTable,
  iconScale: 0.9,
  name: 'Sheet',
};
