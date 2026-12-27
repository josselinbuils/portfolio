import { createGUID } from '@/platform/utils/createGUID';

import { getStructureLimit } from '../file/getStructureLimit';
import { COLUMNS_MAX, ROWS_MAX } from '../formulas/addresses';
import { changeStructure } from '../formulas/changeStructure';
import { copySheet } from '../formulas/copySheet';
import { removeSheet } from '../formulas/removeSheet';
import { renameSheet as renameWorkbookSheet } from '../formulas/renameSheet';
import {
  type Column,
  type Range,
  type Row,
  type Sheet,
  type StructureChange,
  type Workbook,
} from '../types/Workbook';
import {
  commitWorkbook,
  edit,
  getActiveSheet,
  getSelection,
  showError,
} from './documentActions';
import { canPickReference, commitEditing } from './editingActions';
import { clearCriteria } from './filterActions';
import { getFitWidth } from './geometry';
import { selectRange } from './selectionActions';
import { getFirstSheetId, useSheetStore } from './useSheetStore';
import { getSheet, getUsedRange, updateSheet } from './utils/cells';
import { createFilterTest } from './utils/filters';
import { getReferences } from './utils/formulaText';
import { expandToMerges } from './utils/ranges';

export type LineAxis = 'column' | 'row';

const NAME_MAX_LENGTH = 31;

const { getState, setState } = useSheetStore;

/** The formula being typed stays open, to pick cells of the other sheet. */
export function activateSheet(sheetId: string, caret = -1): void {
  if (canPickReference(caret) || commitEditing()) {
    setState({ sheetId });
  }
}

export function addSheet(): void {
  const { history, sheetId } = getState();
  const { workbook } = history.present;
  const { sheets } = workbook;
  let number = sheets.length;
  let name: string;

  do {
    name = `Sheet${++number}`;
  } while (isNameUsed(workbook, name));

  const index = sheets.findIndex(({ id }) => id === sheetId) + 1;
  const id = createGUID();
  const sheet = createEmptySheet(getSheet(workbook, sheetId), id, name);

  commitWorkbook(
    { ...workbook, sheets: sheets.toSpliced(index, 0, sheet) },
    undefined,
    id,
  );
}

/** Adds as many rows or columns as the selection has, or removes the ones that it has. */
export function changeLines(
  axis: LineAxis,
  type: 'delete' | 'insertAfter' | 'insertBefore',
): void {
  const state = getState();
  const { file } = state.history.present;
  const { id: sheetId } = getActiveSheet(state);
  const { first, last } = getSelectedLines(axis);
  const limit = getStructureLimit(file, sheetId);

  if (limit !== undefined) {
    showError(limit);
    return;
  }
  const count = last - first + 1;

  if (count === (axis === 'row' ? ROWS_MAX : COLUMNS_MAX)) {
    showError(`Some ${axis}s have to stay.`);
    return;
  }
  edit((workbook, sheet) =>
    changeStructure(
      axis === 'column' && type === 'delete'
        ? clearCriteria(workbook, sheet, { left: first, right: last })
        : workbook,
      type === 'delete'
        ? getRemovals(workbook, sheet, axis, first, last)
        : {
            axis,
            count,
            index: type === 'insertAfter' ? last + 1 : first,
            sheetId,
            type: 'insert',
          },
    ),
  );
}

/** With the default sizes of another one. */
export function createEmptySheet(
  { defaultColumnWidth, defaultRowHeight }: Sheet,
  id: string,
  name: string,
): Sheet {
  return {
    columns: new Map(),
    comments: new Map(),
    conditionalFormats: [],
    defaultColumnWidth,
    defaultRowHeight,
    frozen: { columns: 0, rows: 0 },
    hasGridLines: true,
    id,
    isHidden: false,
    links: new Map(),
    merges: [],
    name,
    objects: [],
    rows: new Map(),
    validations: [],
  };
}

export function deleteSheet(sheetId: string): void {
  const { file, workbook } = getState().history.present;
  const limit = file.limits?.get(sheetId)?.remove;
  const sheets = workbook.sheets.filter(({ id }) => id !== sheetId);

  if (limit !== undefined) {
    showError(limit);
    return;
  }
  if (!sheets.some(({ isHidden }) => !isHidden)) {
    showError('A spreadsheet needs at least one visible sheet.');
    return;
  }
  const index = workbook.sheets.findIndex(({ id }) => id === sheetId);
  const nextSheet =
    sheets.slice(index).find(({ isHidden }) => !isHidden) ??
    sheets.slice(0, index).findLast(({ isHidden }) => !isHidden);

  commitWorkbook(removeSheet(workbook, sheetId), undefined, nextSheet?.id);
}

export function duplicateSheet(sheetId: string): void {
  const { file, workbook } = getState().history.present;
  const sheet = getSheet(workbook, sheetId);
  const limit = file.limits?.get(sheetId)?.duplicate;

  if (limit !== undefined) {
    showError(limit);
    return;
  }
  const baseName = sheet.name.replace(/ \(\d+\)$/, '');
  let number = 1;
  let name: string;

  do {
    const suffix = ` (${++number})`;
    name = baseName.slice(0, NAME_MAX_LENGTH - suffix.length) + suffix;
  } while (isNameUsed(workbook, name));

  const id = createGUID();
  commitWorkbook(copySheet(workbook, sheet, { id, name }), undefined, id);
}

/** Gives rows or columns the size of their content. */
export function fitLines(
  axis: LineAxis,
  indexes = getSelectedIndexes(axis),
): void {
  edit((workbook, sheet) =>
    updateSheet(workbook, sheet.id, () =>
      axis === 'row'
        ? updateRows(sheet, indexes, ({ height, ...row }) => row)
        : updateColumns(sheet, indexes, (column, index) => ({
            ...column,
            width: getFitWidth(workbook, sheet, index),
          })),
    ),
  );
}

export function getSelectedIndexes(axis: LineAxis): number[] {
  const { ranges } = getSelection(getState());
  const { bottom, right } = getUsedRange(getActiveSheet(getState()));

  return [
    ...new Set(
      ranges.flatMap((range) => {
        const [first, last] = getLines(axis, range);
        // Not all the empty ones when the whole sheet is selected
        const end =
          last === (axis === 'row' ? ROWS_MAX : COLUMNS_MAX) - 1
            ? Math.max(axis === 'row' ? bottom : right, first)
            : last;

        return Array.from(
          { length: end - first + 1 },
          (_, index) => first + index,
        );
      }),
    ),
  ];
}

/** Selects what an address or a name refers to. Returns false if it is nothing. */
export function goTo(text: string): boolean {
  const { names, sheets, tables } = getState().history.present.workbook;
  const isNamed = ({ name }: { name: string }) =>
    name.toLowerCase() === text.trim().toLowerCase();
  const table = tables.find(isNamed);
  const reference = getReferences(
    `=${names.find(isNamed)?.formula ?? text.trim()}`,
  ).at(0);
  const range = table?.range ?? reference?.range;
  const sheetId =
    table?.sheetId ??
    (reference?.sheetName === undefined
      ? getState().sheetId
      : sheets.find(
          ({ name }) =>
            name.toLowerCase() === reference.sheetName?.toLowerCase(),
        )?.id);

  if (!range || sheetId === undefined) {
    showError('There is no cell with this address.');
    return false;
  }
  activateSheet(sheetId);
  selectRange(expandToMerges(range, getSheet({ sheets }, sheetId).merges));
  return true;
}

export function isNameUsed({ sheets }: Workbook, name: string): boolean {
  return sheets.some(
    (sheet) => sheet.name.toLowerCase() === name.toLowerCase(),
  );
}

export function moveSheet(sheetId: string, step: -1 | 1): void {
  const { workbook } = getState().history.present;
  const sheets = [...workbook.sheets];
  const index = sheets.findIndex(({ id }) => id === sheetId);
  let newIndex = index + step;

  // The hidden ones are not seen
  while (sheets.at(newIndex)?.isHidden && newIndex > 0) {
    newIndex += step;
  }
  if (newIndex >= 0 && newIndex < sheets.length) {
    const [sheet] = sheets.splice(index, 1);
    sheets.splice(newIndex, 0, sheet);
    commitWorkbook({ ...workbook, sheets });
  }
}

/** Returns false when the name cannot be used. */
export function renameSheet(sheetId: string, newName: string): boolean {
  const { workbook } = getState().history.present;
  const name = newName.trim();
  const { name: previousName } = getSheet(workbook, sheetId);

  if (name === previousName || name === '') {
    return true;
  }
  const mistake =
    name.length > NAME_MAX_LENGTH
      ? `The name of a sheet has ${NAME_MAX_LENGTH} characters at most.`
      : /[*/:?[\\\]]|^'|'$/.test(name)
        ? 'The name of a sheet cannot have any of these characters: * / : ? [ \\ ]'
        : isNameUsed(workbook, name) &&
            name.toLowerCase() !== previousName.toLowerCase()
          ? 'Another sheet already has this name.'
          : undefined;

  if (mistake !== undefined) {
    showError(mistake);
    return false;
  }
  commitWorkbook(renameWorkbookSheet(workbook, sheetId, name));
  return true;
}

export function setLinesHidden(axis: LineAxis, isHidden: boolean): void {
  const { first, last } = getSelectedLines(axis);
  // The hidden ones beside the selection are shown too
  const indexes = getSelectedIndexes(axis);

  edit((workbook, sheet) => {
    const items = axis === 'row' ? sheet.rows : sheet.columns;

    if (!isHidden) {
      for (let index = first - 1; items.get(index)?.isHidden; index--) {
        indexes.push(index);
      }
      for (let index = last + 1; items.get(index)?.isHidden; index++) {
        indexes.push(index);
      }
    }
    return updateSheet(workbook, sheet.id, () =>
      axis === 'row'
        ? updateRows(sheet, indexes, (row) => ({ ...row, isHidden }))
        : updateColumns(sheet, indexes, (column) => ({ ...column, isHidden })),
    );
  });
}

export function setLineSize(
  axis: LineAxis,
  indexes: readonly number[],
  size: number,
): void {
  edit((workbook, sheet) =>
    updateSheet(workbook, sheet.id, () =>
      axis === 'row'
        ? updateRows(sheet, indexes, (row) => ({
            ...row,
            height: size === 0 ? row.height : size,
            isHidden: size === 0,
          }))
        : updateColumns(sheet, indexes, (column) => ({
            ...column,
            isHidden: size === 0,
            width: size === 0 ? column.width : size,
          })),
    ),
  );
}

export function setSheetHidden(sheetId: string, isHidden: boolean): void {
  const { history, sheetId: activeId } = getState();
  const { workbook } = history.present;
  const newWorkbook = updateSheet(workbook, sheetId, (sheet) => ({
    ...sheet,
    isHidden,
  }));

  if (newWorkbook.sheets.every((sheet) => sheet.isHidden)) {
    showError('A spreadsheet needs at least one visible sheet.');
    return;
  }
  commitWorkbook(
    newWorkbook,
    undefined,
    !isHidden
      ? sheetId
      : sheetId === activeId
        ? getFirstSheetId(newWorkbook)
        : activeId,
  );
}

/** Freezes what is above the active cell and at its left, or the first row. */
export function toggleFrozen(): void {
  const { active } = getSelection(getState());

  edit((workbook, sheet) =>
    updateSheet(workbook, sheet.id, () => ({
      ...sheet,
      frozen:
        sheet.frozen.columns + sheet.frozen.rows > 0
          ? { columns: 0, rows: 0 }
          : active.column + active.row > 0
            ? { columns: active.column, rows: active.row }
            : { columns: 0, rows: 1 },
    })),
  );
}

function getLines(axis: LineAxis, range: Range): [first: number, last: number] {
  return axis === 'row' ? [range.top, range.bottom] : [range.left, range.right];
}

/**
 * Without the rows hidden by a filter, by group of lines that follow each other.
 * From the last one, so that the others stay at the same place.
 */
function getRemovals(
  { tables }: Workbook,
  sheet: Sheet,
  axis: LineAxis,
  first: number,
  last: number,
): StructureChange[] {
  const isFiltered = createFilterTest(sheet, tables);
  const removals: StructureChange[] = [];

  for (let index = last; index >= first; index--) {
    const removal = removals.at(-1);

    if (axis === 'row' && isFiltered(index)) {
      continue;
    }
    if (removal?.index === index + 1) {
      removal.count++;
      removal.index = index;
    } else {
      removals.push({
        axis,
        count: 1,
        index,
        sheetId: sheet.id,
        type: 'delete',
      });
    }
  }
  return removals;
}

function getSelectedLines(axis: LineAxis): { first: number; last: number } {
  const { ranges } = getSelection(getState());
  const [first, last] = getLines(axis, ranges[ranges.length - 1]);

  return { first, last };
}

function updateColumns(
  sheet: Sheet,
  indexes: readonly number[],
  update: (column: Column, index: number) => Column,
): Sheet {
  const columns = new Map(sheet.columns);

  for (const index of indexes) {
    columns.set(index, update(columns.get(index) ?? {}, index));
  }
  return { ...sheet, columns };
}

function updateRows(
  sheet: Sheet,
  indexes: readonly number[],
  update: (row: Row) => Row,
): Sheet {
  const rows = new Map(sheet.rows);

  for (const index of indexes) {
    rows.set(index, update(rows.get(index) ?? { cells: new Map() }));
  }
  return { ...sheet, rows };
}
