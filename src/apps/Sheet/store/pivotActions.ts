import { createGUID } from '@/platform/utils/createGUID';

import { getPivotRanges, isSamePivot, type KnownPivot } from '../pivots/areas';
import { CAPTIONS } from '../pivots/captions';
import { getFirstFields } from '../pivots/changeFields';
import { openSource } from '../pivots/openSource';
import { removePivots } from '../pivots/removePivots';
import {
  type PivotDefinition,
  type PivotSource,
  type PivotTable,
} from '../types/PivotTable';
import { type Workbook } from '../types/Workbook';
import { getValue } from './calculator';
import {
  commitWorkbook,
  edit,
  getActiveSheet,
  getSelection,
  showError,
} from './documentActions';
import { getActivePivot } from './helpers/getActivePivot';
import { redrawPivot } from './helpers/updatePivots';
import { createEmptySheet, isNameUsed } from './sheetActions';
import { type SheetState, useSheetStore } from './useSheetStore';
import { getRegion } from './utils/cells';
import {
  containsRange,
  createRange,
  intersects,
  isInRange,
  isSingleCell,
} from './utils/ranges';

/** As in Excel, which leaves the room of a filter above it. */
const FIRST_POSITION = { column: 0, row: 2 };
const SHEET_NAME = 'Pivot table';

const { getState, setState } = useSheetStore;

/** Writes the active pivot table again with other fields. */
export function changePivot(
  pivot: PivotTable,
  definition: PivotDefinition,
): void {
  const state = getState();
  const newPivot = { ...pivot, definition };

  try {
    const workbook = redrawPivot(
      replacePivot(state.history.present.workbook, pivot, newPivot),
      newPivot,
    );
    const { active } = getSelection(state);
    const range = workbook.pivots?.find((item) =>
      isSamePivot(item, pivot),
    )?.range;
    const isLeft = range && !isInRange(range, active);
    const position = { column: range?.left ?? 0, row: range?.top ?? 0 };

    commitWorkbook(
      workbook,
      isLeft
        ? {
            active: position,
            focus: position,
            ranges: [createRange(position)],
          }
        : undefined,
    );
  } catch (error) {
    showError(error);
  }
}

export function changePivotSource(
  pivot: KnownPivot,
  source: PivotSource,
): void {
  if (
    'range' in source &&
    source.sheetId === pivot.sheetId &&
    getPivotRanges(pivot).some((range) => intersects(range, source.range))
  ) {
    showError('A pivot table cannot read its own cells.');
  } else {
    changePivot(pivot, { ...pivot.definition, source });
  }
}

/** From the selected cells or the ones around the active one, on a sheet of its own. */
export function insertPivot(): void {
  const state = getState();

  if (getActivePivot(state)) {
    setState({ panel: 'pivot' });
    return;
  }
  const { workbook } = state.history.present;
  const { sheets } = workbook;

  try {
    const source = findSelectedSource(state);
    const opened = openSource(workbook, source, getValue);
    let number = 1;
    let sheetName = SHEET_NAME;

    while (isNameUsed(workbook, sheetName)) {
      sheetName = `${SHEET_NAME} ${++number}`;
    }
    const sheet = createEmptySheet(
      getActiveSheet(state),
      createGUID(),
      sheetName,
    );
    const pivot: KnownPivot = {
      definition: {
        captions: CAPTIONS,
        columnNames: opened.names,
        columns: [],
        filters: [],
        hasGrandColumn: true,
        hasGrandRow: true,
        layout: 'compact',
        source,
        ...getFirstFields(opened),
      },
      filterCount: 0,
      isChanged: true,
      lines: { columns: [], rows: [] },
      name: getFreeName(workbook),
      range: createRange(FIRST_POSITION),
      sheetId: sheet.id,
      style: state.history.present.file.newPivotStyle,
    };
    const newWorkbook = redrawPivot(
      {
        ...workbook,
        pivots: [...(workbook.pivots ?? []), pivot],
        sheets: sheets.toSpliced(
          sheets.findIndex(({ id }) => id === state.sheetId) + 1,
          0,
          sheet,
        ),
      },
      pivot,
    );

    if (
      commitWorkbook(
        newWorkbook,
        {
          active: FIRST_POSITION,
          focus: FIRST_POSITION,
          ranges: [createRange(FIRST_POSITION)],
        },
        sheet.id,
      )
    ) {
      setState({ panel: 'pivot' });
    }
  } catch (error) {
    showError(error);
  }
}

/** With its cells. */
export function removePivot(pivot: PivotTable): void {
  edit((workbook) => removePivots(workbook, (item) => item === pivot));
}

/** The cells of a table are known by its name, so that the rows added to it are read too. */
function findSelectedSource(state: SheetState): PivotSource {
  const { tables } = state.history.present.workbook;
  const sheet = getActiveSheet(state);
  const { active, ranges } = getSelection(state);
  const selectedRange = ranges[ranges.length - 1];
  const range = isSingleCell(selectedRange)
    ? getRegion(sheet, active)
    : selectedRange;
  const table = tables.find(
    (item) =>
      item.sheetId === sheet.id &&
      isInRange(item.range, active) &&
      (isSingleCell(selectedRange) || containsRange(item.range, range)),
  );

  if (!table && isSingleCell(range)) {
    throw new Error(
      'Select the cells to summarize first, with the names of their columns in the first row.',
    );
  }
  return table ? { name: table.name } : { range, sheetId: sheet.id };
}

function getFreeName({ pivots = [] }: Workbook): string {
  let number = 1;

  while (pivots.some(({ name }) => name === `PivotTable${number}`)) {
    number++;
  }
  return `PivotTable${number}`;
}

function replacePivot(
  workbook: Workbook,
  pivot: PivotTable,
  newPivot: PivotTable,
): Workbook {
  return {
    ...workbook,
    pivots: workbook.pivots?.map((item) => (item === pivot ? newPivot : item)),
  };
}
