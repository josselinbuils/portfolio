import { type Position, type Workbook } from '../../types/Workbook';
import { getSheet, getStyleIndex } from '../utils/cells';
import { createStyleList } from '../utils/styles';
import { type ListItem } from '../validations';
import { editCells } from './editCells';

/** Exactly the value of the list, with its format if the cell has none. */
export function writeListItem(
  workbook: Workbook,
  sheetId: string,
  position: Position,
  { format, value }: ListItem,
): Workbook {
  const { addStyle, styles } = createStyleList(workbook.styles);
  const style = styles[getStyleIndex(getSheet(workbook, sheetId), position)];
  const cell = {
    styleIndex: addStyle(
      format !== undefined && style.format === 'General'
        ? { ...style, format }
        : style,
    ),
    value,
  };

  return { ...editCells(workbook, sheetId, [{ cell, position }]), styles };
}
