import { parseCsv } from '../file/csv';
import { type Range } from '../types/Workbook';
import {
  edit,
  getActiveSheet,
  getSelection,
  showError,
} from './documentActions';
import { getDisplay } from './getDisplay';
import { getShownRange } from './getShownRange';
import { createHtmlTable } from './helpers/createHtmlTable';
import { freezeCells } from './helpers/freezeCells';
import { moveCells } from './helpers/moveCells';
import { pasteCells } from './helpers/pasteCells';
import { pasteTable } from './helpers/pasteTable';
import { readHtmlTable } from './helpers/readHtmlTable';
import { useSheetStore } from './useSheetStore';
import { getSheet } from './utils/cells';
import {
  containsRange,
  intersectRanges,
  isWholeColumns,
  isWholeRows,
} from './utils/ranges';

type ClipboardContent = { html: string; text: string };

/** Beyond, only the text is given to the other apps. */
const HTML_CELLS_MAX = 200_000;

const { getState, setState } = useSheetStore;

export function copySelection(isCut: boolean): ClipboardContent | undefined {
  const state = getState();
  const { ranges } = getSelection(state);
  const sheet = getActiveSheet(state);
  const { workbook } = state.history.present;

  if (ranges.length > 1) {
    showError('Several ranges cannot be copied at once.');
    return;
  }
  const [range] = ranges;
  // Whole rows and columns are empty after the last cells
  const content =
    isWholeColumns(range) || isWholeRows(range)
      ? intersectRanges(range, { ...getShownRange(sheet), left: 0, top: 0 })
      : range;

  const { bottom, left, right, top } = content ?? range;
  const rows = content
    ? Array.from({ length: bottom - top + 1 }, (_row, row) =>
        Array.from({ length: right - left + 1 }, (_column, column) => {
          const { text: cellText } = getDisplay(workbook, sheet, {
            column: left + column,
            row: top + row,
          });

          return /["\t\n]/.test(cellText)
            ? `"${cellText.replaceAll('"', '""')}"`
            : cellText;
        }).join('\t'),
      )
    : [];
  const text = rows.join('\n');

  setState({
    clipboard: {
      isCut,
      range,
      sheet: content ? freezeCells(sheet, content) : sheet,
      text,
      workbook,
    },
    message: undefined,
  });

  return {
    html:
      content && rows.length * (right - left + 1) <= HTML_CELLS_MAX
        ? createHtmlTable(workbook, sheet, content)
        : '',
    text,
  };
}

/** Pastes with the content of the clipboard of the system. */
export function paste(
  { html, text }: ClipboardContent,
  { isValuesOnly = false } = {},
): void {
  const state = getState();
  const { clipboard } = state;
  const { ranges } = getSelection(state);
  const target = ranges[ranges.length - 1];

  if (clipboard?.text === text.replaceAll('\r\n', '\n')) {
    pasteOwnCells(target, isValuesOnly);
    return;
  }
  let pastedRange = target;

  edit((workbook, sheet) => {
    const table =
      (!isValuesOnly && html && readHtmlTable(html)) ||
      parseCsv(`sep=\t\n${text}`).map((row) =>
        row.map((cellText) => ({ text: cellText })),
      );

    if (table.length === 0) {
      return workbook;
    }
    const result = pasteTable(workbook, sheet, table, target);
    pastedRange = result.range;

    return result.workbook;
  });
  selectPasted(pastedRange);
}

/** With the permission that the shortcut does not need. */
export async function pasteFromMenu(isValuesOnly: boolean): Promise<void> {
  try {
    const [item] = await navigator.clipboard.read();
    const read = async (type: string) =>
      item.types.includes(type) ? (await item.getType(type)).text() : '';

    paste(
      { html: await read('text/html'), text: await read('text/plain') },
      { isValuesOnly },
    );
  } catch {
    showError('The browser does not allow it here. Paste with the keyboard.');
  }
}

export async function writeSelection(isCut: boolean): Promise<void> {
  const content = copySelection(isCut);

  if (!content) {
    return;
  }
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': content.html,
        'text/plain': content.text,
      }),
    ]);
  } catch {
    showError('The browser does not allow it here. Copy with the keyboard.');
  }
}

function pasteOwnCells(target: Range, isValuesOnly: boolean): void {
  const { clipboard, sheetId } = getState();

  if (!clipboard) {
    return;
  }
  let pastedRange = target;

  edit((workbook, sheet) => {
    const result = clipboard.isCut
      ? moveCells(
          workbook,
          getSheet(workbook, clipboard.sheet.id),
          clipboard.range,
          sheet,
          target,
        )
      : pasteCells(workbook, clipboard, sheet, target, isValuesOnly);
    pastedRange = result.range;

    return result.workbook;
  });
  if (sheetId === getState().sheetId) {
    selectPasted(pastedRange);
  }
}

function selectPasted(range: Range): void {
  const state = getState();
  const { active, ranges } = getSelection(state);

  if (!containsRange(ranges[ranges.length - 1], range)) {
    setState({
      selections: new Map(state.selections).set(state.sheetId, {
        active: { column: range.left, row: range.top },
        focus: active,
        ranges: [range],
      }),
    });
  }
}
