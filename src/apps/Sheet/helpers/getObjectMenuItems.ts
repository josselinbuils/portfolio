import { type MenuItemDescriptor } from '@/platform/components/Menu/useMenu';

import { canEditChart, openObject, removeObject } from '../store/objectActions';
import { type SheetObject } from '../types/Workbook';

/** What can be done with a chart or a picture. */
export function getObjectMenuItems(object: SheetObject): MenuItemDescriptor[] {
  return [
    ...(canEditChart(object)
      ? [{ onClick: () => openObject(object), title: 'Edit chart' }]
      : []),
    {
      onClick: () => removeObject(object),
      title: object.kind === 'chart' ? 'Delete chart' : 'Delete picture',
    },
  ];
}
