import { type MenuItemDescriptor } from '@/platform/components/Menu/useMenu';

import { useSheetStore } from '../../../../../store/useSheetStore';

export function getInsertMenuItems(): MenuItemDescriptor[] {
  return [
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
