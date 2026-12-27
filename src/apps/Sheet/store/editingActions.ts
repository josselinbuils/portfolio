import { getInputText } from '../formats/getInputText';
import { findPivot } from '../pivots/areas';
import {
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { calculate, getValue } from './calculator';
import {
  commitWorkbook,
  edit,
  getActiveSheet,
  getSelection,
  showError,
} from './documentActions';
import { createTypedCell } from './helpers/createTypedCell';
import { editCells } from './helpers/editCells';
import { getActivePivot } from './helpers/getActivePivot';
import { getPivotRefusal } from './helpers/updatePivots';
import { widenColumn } from './helpers/widenColumn';
import { writeListItem } from './helpers/writeListItem';
import { findCaptionOwner, renameCell } from './pivotActions';
import { type Editing, useSheetStore } from './useSheetStore';
import { getCell, getSheet, getStyleIndex } from './utils/cells';
import {
  cycleReference,
  getReferenceText,
  isReferenceExpected,
} from './utils/formulaText';
import { createStyleList } from './utils/styles';
import { findListItem, getMistake, type ListItem } from './validations';

const { getState, setState } = useSheetStore;

export function cancelEditing(): void {
  const { editing } = getState();

  if (editing) {
    setState({ editing: undefined, sheetId: editing.sheetId });
  }
}

/** Whether a click on a cell writes its address in the formula being typed. */
export function canPickReference(caret: number): boolean {
  const { editing } = getState();

  return (
    editing !== undefined &&
    (editing.pick?.end === caret || isReferenceExpected(editing.text, caret))
  );
}

/** Writes a value of its list in the cell being typed in, or in the active one. */
export function chooseListItem(item: ListItem): void {
  const state = getState();
  const position = state.editing?.position ?? getSelection(state).active;

  edit((workbook, { id }) => writeListItem(workbook, id, position, item));
}

/** Returns false when what is typed cannot be kept, which stays to be corrected. */
export function commitEditing(): boolean {
  const { editing, history, selections } = getState();

  if (!editing) {
    return true;
  }
  const { initialText, position, sheetId, text } = editing;
  const pivot = findPivot(history.present.workbook, sheetId, position);

  if (text === initialText) {
    cancelEditing();
    return true;
  }
  if (pivot) {
    return renameCell(pivot, position, text);
  }

  try {
    const { file, workbook } = history.present;
    const item = findListItem(
      workbook,
      getSheet(workbook, sheetId),
      position,
      text,
    );
    const newWorkbook = item
      ? writeListItem(workbook, sheetId, position, item)
      : typeInCells(workbook, sheetId, [{ position, text }]);

    calculate({ file, workbook: newWorkbook });
    const mistake = getMistake(
      newWorkbook,
      getSheet(newWorkbook, sheetId),
      position,
    );

    if (mistake) {
      calculate({ file, workbook });
      throw new Error(mistake);
    }
    return commitWorkbook(
      widenColumn(newWorkbook, sheetId, position),
      selections.get(sheetId),
      sheetId,
    );
  } catch (error) {
    showError(error);
    return false;
  }
}

/** Changes which parts of the reference at the caret are fixed. */
export function cycleTypedReference(caret: number): void {
  const { editing } = getState();
  const result = editing && cycleReference(editing.text, caret);

  if (result) {
    setEditing({ caret: result.position, text: result.text });
  }
}

/** Starts at the end of the content of the active cell. A pivot table is set in its panel, apart from its names. */
export function editActiveCell(): void {
  if (!canEditActiveCell()) {
    setState({ panel: 'pivot' });
    return;
  }
  startEditing();
  setEditing({ caret: getActiveText().length });
}

/** Text to edit in the active cell. */
export function getActiveText(state = getState()): string {
  return getText(
    state.history.present.workbook,
    getActiveSheet(state),
    getSelection(state).active,
  );
}

/** Writes an address in the formula being typed, in place of the last one picked. */
export function pickReference(
  range: Range,
  {
    anchor,
    caret,
    focus,
  }: { anchor: Position; caret: number; focus: Position },
): void {
  const { editing, history, sheetId } = getState();

  if (!editing || !canPickReference(caret)) {
    return;
  }
  const { pick = { end: caret, start: caret }, text } = editing;
  const reference = getReferenceText(
    range,
    sheetId === editing.sheetId
      ? undefined
      : getSheet(history.present.workbook, sheetId).name,
  );
  const end = pick.start + reference.length;

  setEditing({
    caret: end,
    pick: { anchor, end, focus, start: pick.start },
    text: text.slice(0, pick.start) + reference + text.slice(pick.end),
  });
}

/** Replaces some words in the content of cells, whatever their case. */
export function replaceTexts(
  positions: readonly Position[],
  words: string,
  replacement: string,
): void {
  const pattern = new RegExp(RegExp.escape(words), 'gi');

  edit((workbook, sheet) =>
    typeInCells(
      workbook,
      sheet.id,
      positions.flatMap((position) => {
        const text = getText(workbook, sheet, position);
        const newText = text.replace(pattern, () => replacement);

        return newText === text ? [] : [{ position, text: newText }];
      }),
    ),
  );
}

/** Changes what is being typed. */
export function setEditing(change: Partial<Editing>): void {
  const { editing } = getState();

  if (editing) {
    setState({
      editing: { ...editing, caret: undefined, pick: undefined, ...change },
      message: undefined,
    });
  }
}

/** Starts with the content of the active cell, or with what is typed over it. */
export function startEditing(
  text?: string,
  { areArrowsFree = text === undefined }: Partial<Editing> = {},
): void {
  const state = getState();
  const initialText = getActiveText(state);

  if (!canEditActiveCell()) {
    if (text !== undefined) {
      showError(getPivotRefusal(getActivePivot(state)?.limit));
    }
    return;
  }

  setState({
    editing: {
      areArrowsFree,
      initialText,
      position: getSelection(state).active,
      sheetId: state.sheetId,
      text: text ?? initialText,
    },
    message: undefined,
  });
}

/** Whether it is out of the pivot tables, or has a name that can be typed. */
function canEditActiveCell(): boolean {
  const state = getState();
  const pivot = getActivePivot(state);

  return (
    !pivot || findCaptionOwner(pivot, getSelection(state).active) !== undefined
  );
}

function getText(
  { styles, usesDates1904 }: Workbook,
  sheet: Sheet,
  position: Position,
): string {
  const formula = getCell(sheet, position)?.formula;

  return formula === undefined
    ? getInputText(
        getValue(sheet.id, position),
        styles[getStyleIndex(sheet, position)].format,
        { usesDates1904 },
      )
    : `=${formula}`;
}

/** @throws when a text is not a right content. */
function typeInCells(
  workbook: Workbook,
  sheetId: string,
  cells: readonly { position: Position; text: string }[],
): Workbook {
  const sheet = getSheet(workbook, sheetId);
  const { addStyle, styles } = createStyleList(workbook.styles);
  const changes = cells.map(({ position, text }) => {
    const { style, ...content } = createTypedCell(
      text,
      styles[getStyleIndex(sheet, position)],
      workbook,
      sheet,
      position,
    );

    return { cell: { ...content, styleIndex: addStyle(style) }, position };
  });

  return { ...editCells(workbook, sheetId, changes), styles };
}
