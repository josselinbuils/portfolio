import { faTable } from '@fortawesome/free-solid-svg-icons/faTable';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const SheetEditorDescriptor: AppDescriptor = {
  acceptsTarget: true,
  description: 'Spreadsheet editor.',
  factory: () => import('./SheetEditor'),
  icon: faTable,
  iconScale: 0.9,
  name: 'SheetEditor',
};
