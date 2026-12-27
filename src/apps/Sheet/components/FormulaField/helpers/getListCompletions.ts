import { type MenuItemDescriptor } from '@/platform/components/Menu/useMenu';

import { chooseListItem, commitEditing } from '../../../store/editingActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getSheet } from '../../../store/utils/cells';
import { isFormula } from '../../../store/utils/formulaText';
import { getListItems, getValidation } from '../../../store/validations';

const ITEMS_MAX = 100;

/** Values of the list of the cell that contain what is typed, nothing if it has no list. */
export function getListCompletions(
  text: string,
): MenuItemDescriptor[] | undefined {
  const { editing, history } = useSheetStore.getState();

  if (!editing || isFormula(text)) {
    return undefined;
  }
  const { workbook } = history.present;
  const sheet = getSheet(workbook, editing.sheetId);
  const items = getListItems(workbook, sheet, editing.position);

  if (!items || text.trim() === '') {
    return items && [];
  }
  const typedText = text.trim().toLowerCase();
  const getRank = (item: string): number =>
    [item === typedText, item.startsWith(typedText), true].indexOf(true);
  const completions = items
    .map((item) => ({ item, lowerText: item.text.toLowerCase() }))
    .filter(({ lowerText }) => lowerText.includes(typedText))
    .sort((a, b) => getRank(a.lowerText) - getRank(b.lowerText))
    .slice(0, ITEMS_MAX)
    .map(({ item }) => ({
      onClick: () => chooseListItem(item),
      title: item.text,
    }));

  // The Enter key takes the first one
  return completions.length === 0 ||
    getValidation(sheet, editing.position)?.rule.isStrict
    ? completions
    : [{ onClick: commitEditing, title: text }, ...completions];
}
