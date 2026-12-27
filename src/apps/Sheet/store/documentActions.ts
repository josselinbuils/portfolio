import { commit, type History, redo, undo } from '@/apps/shared/utils/history';
import { download } from '@/platform/utils/download';

import { createFile } from '../file/createFile';
import { writeCsv } from '../file/csv';
import { writeFile } from '../file/writeFile';
import { openLink } from '../links/openLink';
import { type Range, type Sheet, type Workbook } from '../types/Workbook';
import { calculate, getCalculator, getValue } from './calculator';
import { commitEditing } from './editingActions';
import { getDisplay } from './getDisplay';
import { getShownRange } from './getShownRange';
import { applyZooms } from './helpers/applyZooms';
import { canBeText } from './helpers/canBeText';
import { createDocument, TEXT_FILE } from './helpers/createDocument';
import { getFileText } from './helpers/getFileText';
import { storeDocument } from './helpers/storedDocuments';
import { rememberPivotSources, updatePivots } from './helpers/updatePivots';
import {
  getFirstSheetId,
  type Selection,
  type SheetDocument,
  type SheetState,
  useSheetStore,
} from './useSheetStore';
import { getSheet, getStyleIndex } from './utils/cells';
import { createRange, findMerge } from './utils/ranges';

const CSV_TYPE = 'text/csv';
const FILE_EXTENSION = /\.(csv|tsv|txt|xl[st][mx])$/i;
const FIRST_CELL = { column: 0, row: 0 };
const FIRST_RANGE = createRange(FIRST_CELL);
/** Even while the document keeps changing. */
const KEEP_DELAY_MAX_MS = 5000;
const NEW_DOCUMENT_NAME = 'Untitled.xlsx';
const QUIET_MS = 1000;
const XLSX_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Of the sheets where nothing was selected yet, by range. */
const firstSelections = new WeakMap<Range, Selection>();

const { getState, setState } = useSheetStore;

/** When the first change that is not kept in the browser was made. */
let changeDate: number | undefined;
let keepTimeout: ReturnType<typeof setTimeout> | undefined;
let keptWorkbook = getState().history.present.workbook;
let lastRequest = 0;

rememberPivotSources(getState().history.present.workbook);

useSheetStore.subscribe((state, { history, savedWorkbook, zooms }) => {
  if (
    state.history !== history ||
    state.savedWorkbook !== savedWorkbook ||
    state.zooms !== zooms
  ) {
    changeDate ??= Date.now();
    clearTimeout(keepTimeout);
    keepTimeout = setTimeout(
      () => void keepDocument(),
      Math.min(QUIET_MS, changeDate + KEEP_DELAY_MAX_MS - Date.now()),
    );
  }
});

// The page may be closing
document.addEventListener('visibilitychange', () => {
  if (document.hidden && changeDate !== undefined) {
    void keepDocument();
  }
});

window.addEventListener('beforeunload', (event) => {
  const state = getState();

  if (isDirty(state) && state.history.present.workbook !== keptWorkbook) {
    event.preventDefault();
  }
});

/** Makes a new step in the history, unless nothing changed. Returns false if it is refused. */
export function commitWorkbook(
  workbook: Workbook,
  newSelection?: Selection,
  sheetId: string = getState().sheetId,
): boolean {
  const { history, selections } = getState();
  const { file, workbook: previousWorkbook } = history.present;
  let result: ReturnType<typeof updatePivots>;

  if (workbook === previousWorkbook) {
    return true;
  }
  try {
    result = updatePivots(file, previousWorkbook, workbook);
  } catch (error) {
    calculate(history.present);
    showError(error);
    return false;
  }
  const selection =
    newSelection ??
    selections.get(sheetId) ??
    getFirstSelection(getSheet(workbook, sheetId));

  showHistory(
    commit(history, {
      ...history.present,
      place: { selection, sheetId },
      workbook: result.workbook,
    }),
    {
      message: result.message,
      selections: new Map(selections).set(sheetId, selection),
      sheetId,
    },
  );
  return true;
}

/** Changes the workbook, or tells why it cannot be changed. */
export function edit(
  change: (workbook: Workbook, sheet: Sheet) => Workbook,
  selection?: Selection,
): boolean {
  const state = getState();
  const { workbook } = state.history.present;

  try {
    return commitWorkbook(change(workbook, getActiveSheet(state)), selection);
  } catch (error) {
    showError(error);
    return false;
  }
}

export function exportCsv(sheetId: string): void {
  const { name, workbook } = getState().history.present;
  const { name: sheetName } = getSheet(workbook, sheetId);

  download(
    `${name.replace(FILE_EXTENSION, '')} - ${sheetName}.csv`,
    new Blob([createCsv(sheetId)], { type: CSV_TYPE }),
  );
}

export function getActiveSheet({ history, sheetId }: SheetState): Sheet {
  return getSheet(history.present.workbook, sheetId);
}

export function getSelection({
  history,
  selections,
  sheetId,
}: SheetState): Selection {
  return (
    selections.get(sheetId) ??
    getFirstSelection(getSheet(history.present.workbook, sheetId))
  );
}

export function isDirty({ history, savedWorkbook }: SheetState): boolean {
  return history.present.workbook !== savedWorkbook;
}

export async function openLinkedDocument(link: string): Promise<boolean> {
  return openDocument(async () => {
    const { data, name } = await openLink(link);

    return createDocument(data, name, { link });
  });
}

export async function openLocalFile(
  file: File,
  handle?: FileSystemFileHandle,
): Promise<void> {
  await openDocument(async () =>
    createDocument(new Uint8Array(await file.arrayBuffer()), file.name, {
      handle,
    }),
  );
}

export async function openNewDocument(): Promise<void> {
  await openDocument(async () => {
    const file = await createFile();

    return { file, name: NEW_DOCUMENT_NAME, workbook: file.workbook };
  });
}

export function redoLast(): void {
  moveInHistory(redo);
}

/** Writes the file it comes from if the browser allows it, or downloads one. */
export async function save(): Promise<void> {
  const document = getState().history.present;
  const { file, handle, name, workbook } = document;
  const isText = TEXT_FILE.test(name) && canBeText(workbook);
  const extension = file.hasMacros ? '.xlsm' : '.xlsx';
  const newName =
    isText || name.toLowerCase().endsWith(extension)
      ? name
      : name.replace(FILE_EXTENSION, '') + extension;

  setState({ message: undefined });

  try {
    // Asks for the permission, which must be done at once
    const permission =
      newName === name
        ? handle?.createWritable().catch(() => undefined)
        : undefined;
    // Before the answer, as another document may be opened meanwhile
    const content = isText
      ? new Blob([createCsv(workbook.sheets[0].id)], { type: CSV_TYPE })
      : new Blob([await createXlsx(document)], { type: XLSX_TYPE });
    const writable = await permission;

    if (writable) {
      await writable.write(content);
      await writable.close();
    } else {
      download(newName, content);
    }
    setState({
      message:
        isText || !TEXT_FILE.test(name)
          ? undefined
          : `Saved as ${newName}, as a text file only has the values of one sheet.`,
      savedWorkbook: workbook,
    });
  } catch (error) {
    showError(error);
  }
}

export function showError(error: unknown): void {
  setState({
    message: error instanceof Error ? error.message : String(error),
  });
}

export function undoLast(): void {
  moveInHistory(undo);
}

/** Texts of a sheet, as it shows them unless they go back to the text file that they come from. */
function createCsv(sheetId: string): string {
  const { separator, workbook } = getState().history.present;
  const sheet = getSheet(workbook, sheetId);
  const { bottom, right } = getShownRange(sheet);

  return writeCsv(
    Array.from({ length: bottom + 1 }, (_row, row) =>
      Array.from({ length: right + 1 }, (_column, column) => {
        const position = { column, row };

        return separator === undefined
          ? getDisplay(workbook, sheet, position).text
          : getFileText(
              getValue(sheet.id, position),
              workbook.styles[getStyleIndex(sheet, position)].format,
              separator,
            );
      }),
    ),
    separator,
  );
}

function createXlsx({ file, workbook }: SheetDocument) {
  const calculator = getCalculator();

  return writeFile(
    file,
    applyZooms(workbook, getState().zooms),
    calculator.getValue,
    calculator.isOutdated,
    calculator.getFilledRange,
  );
}

/** The same object each time, for the subscriptions. */
function getFirstSelection({ merges }: Sheet): Selection {
  const range = findMerge(merges, FIRST_CELL) ?? FIRST_RANGE;
  let selection = firstSelections.get(range);

  if (!selection) {
    selection = { active: FIRST_CELL, focus: FIRST_CELL, ranges: [range] };
    firstSelections.set(range, selection);
  }
  return selection;
}

/** Keeps the document in the browser until the next visit. */
async function keepDocument(): Promise<void> {
  const state = getState();
  const { file, link, name, separator, workbook } = state.history.present;

  clearTimeout(keepTimeout);
  changeDate = undefined;

  // The link gives it again as long as it is not edited
  if (link !== undefined && workbook === file.workbook) {
    return;
  }
  try {
    await storeDocument(file, createXlsx(state.history.present), {
      isSaved: !isDirty(state),
      link,
      name,
      separator,
    });
    keptWorkbook = workbook;
  } catch {
    setState({
      message:
        'This document could not be kept in the browser. Save it to not lose it.',
    });
  }
}

function moveInHistory(
  move: (history: History<SheetDocument>) => History<SheetDocument>,
): void {
  const { history, selections, sheetId } = getState();
  const newHistory = move(history);

  if (newHistory === history) {
    return;
  }
  const { workbook } = newHistory.present;
  const { place } = (move === redo ? newHistory : history).present;
  const isKept = (id: string) =>
    workbook.sheets.some((sheet) => sheet.id === id);

  showHistory(newHistory, {
    ...(place &&
      isKept(place.sheetId) && {
        selections: new Map(selections).set(place.sheetId, place.selection),
      }),
    sheetId:
      [place?.sheetId ?? sheetId, sheetId].find(isKept) ??
      getFirstSheetId(workbook),
  });
}

/** Returns false if it cannot be opened, or if another one was asked for meanwhile. */
async function openDocument(
  open: () => Promise<SheetDocument>,
): Promise<boolean> {
  const request = ++lastRequest;
  setState({ isBusy: true, message: undefined });

  try {
    const document = await open();

    // What is being typed is a part of the previous document
    if (request !== lastRequest || !commitEditing()) {
      return false;
    }
    const state = getState();
    const { history } = state;

    if (changeDate !== undefined) {
      void keepDocument();
    }
    showHistory(commit(history, document), {
      clipboard: undefined,
      message: isDirty(state)
        ? `${history.present.name} was not saved. Undo gives it back.`
        : undefined,
      savedWorkbook: document.workbook,
      selections: new Map(),
      sheetId: getFirstSheetId(document.workbook),
    });
    return true;
  } catch (error) {
    if (request === lastRequest) {
      showError(error);
    }
    return false;
  } finally {
    if (request === lastRequest) {
      setState({ isBusy: false });
    }
  }
}

function showHistory(
  history: History<SheetDocument>,
  state: Partial<SheetState>,
): void {
  const { clipboard, history: lastHistory, zooms } = getState();
  const isSameFile = history.present.file === lastHistory.present.file;

  calculate(history.present);
  rememberPivotSources(history.present.workbook);
  setState({
    // What was cut may no longer be there
    clipboard: clipboard?.isCut ? undefined : clipboard,
    editing: undefined,
    message: undefined,
    ...state,
    history,
    // The sheets of two files can have the same id
    zooms: isSameFile ? zooms : new Map(),
  });
}
