import { type MenuItemDescriptor } from '@/platform/components/Menu/useMenu';

import { insertPivot } from '../../../../../store/pivotActions';
import { useSheetStore } from '../../../../../store/useSheetStore';

export function getInsertMenuItems(): MenuItemDescriptor[] {
  return [
    { onClick: insertPivot, title: 'Pivot table' },
    {
      onClick: () => useSheetStore.setState({ panel: 'rules' }),
      title: 'Conditional format',
    },
    {
      onClick: () => useSheetStore.setState({ panel: 'list' }),
      title: 'Dropdown list',
    },
  ];
}
