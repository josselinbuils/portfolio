import { separate } from '@/platform/components/Menu/createMenu';
import { type MenuItemDescriptor } from '@/platform/components/Menu/useMenu';

import { clearSelection, sortSelection } from '../store/cellActions';
import { pasteFromMenu, writeSelection } from '../store/clipboardActions';
import { getSelection } from '../store/documentActions';
import { print } from '../store/printActions';
import {
  changeLines,
  fitLines,
  type LineAxis,
  setLinesHidden,
} from '../store/sheetActions';
import { useSheetStore } from '../store/useSheetStore';
import { isSingleCell } from '../store/utils/ranges';

/** What can be done with the selected cells, columns or rows. */
export function getCellMenuItems(
  area: 'all' | 'cells' | 'column' | 'row',
): MenuItemDescriptor[] {
  const { ranges } = getSelection(useSheetStore.getState());

  return [
    { onClick: () => void writeSelection(true), title: 'Cut' },
    { onClick: () => void writeSelection(false), title: 'Copy' },
    { onClick: () => void pasteFromMenu(false), title: 'Paste' },
    { onClick: () => void pasteFromMenu(true), title: 'Paste values only' },
    ...(area === 'row' ? [] : getLineItems('column', area !== 'cells')),
    ...(area === 'column' ? [] : getLineItems('row', area !== 'cells')),
    ...(area === 'cells' || area === 'column'
      ? [
          {
            onClick: () => sortSelection(false),
            title: separate('Sort A to Z'),
          },
          { onClick: () => sortSelection(true), title: 'Sort Z to A' },
        ]
      : []),
    { onClick: clearSelection, title: separate('Clear contents') },
    ...(ranges.length > 1 || !isSingleCell(ranges[0])
      ? [
          {
            onClick: () => void print(ranges),
            title: 'Print selection',
          },
        ]
      : []),
  ];
}

function getLineItems(
  axis: LineAxis,
  isAboutSize: boolean,
): MenuItemDescriptor[] {
  const [before, after] =
    axis === 'column' ? ['left', 'right'] : ['above', 'below'];

  return [
    {
      onClick: () => changeLines(axis, 'insertBefore'),
      title: separate(`Insert ${axis} ${before}`),
    },
    {
      onClick: () => changeLines(axis, 'insertAfter'),
      title: `Insert ${axis} ${after}`,
    },
    { onClick: () => changeLines(axis, 'delete'), title: `Delete ${axis}` },
    ...(isAboutSize
      ? [
          { onClick: () => setLinesHidden(axis, true), title: `Hide ${axis}` },
          {
            onClick: () => setLinesHidden(axis, false),
            title: `Show hidden ${axis}s`,
          },
          {
            onClick: () => fitLines(axis),
            title: axis === 'column' ? 'Fit width' : 'Fit height',
          },
        ]
      : []),
  ];
}
