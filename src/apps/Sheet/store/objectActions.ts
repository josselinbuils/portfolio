import { createGUID } from '@/platform/utils/createGUID';

import { createSeries, parseCells } from '../charts/chartCells';
import { createChart } from '../charts/helpers/chartXml';
import { readChart } from '../charts/readChart';
import { type Rect } from '../components/Grid/helpers/view';
import {
  type ObjectSpan,
  type Sheet,
  type SheetObject,
  type Workbook,
} from '../types/Workbook';
import {
  commitWorkbook,
  edit,
  getActiveSheet,
  getSelection,
  showError,
} from './documentActions';
import { type Geometry, getGeometry } from './geometry';
import { type SheetState, useSheetStore } from './useSheetStore';
import { type Axis } from './utils/axis';
import { getRegion, updateSheet } from './utils/cells';
import { getReferenceText } from './utils/formulaText';
import { isSingleCell, joinRanges } from './utils/ranges';

/** From the cells to a new chart, in pixels. */
const CHART_GAP = 16;
const CHART_RATIO = 0.6;
const CHART_WIDTH = 480;
/** On each side of a new chart, on a phone. */
const SCREEN_MARGIN = 45;

const { getState, setState } = useSheetStore;

/** Whether it is a chart whose format the app can change. */
export function canEditChart({ chart }: SheetObject): boolean {
  const { theme } = getState().history.present.workbook;
  const drawnChart = chart && readChart(chart, theme);

  return drawnChart !== undefined && !drawnChart.isExtended;
}

/** The one of the shown sheet, unless the cells were selected since. */
export function getSelectedObject(state: SheetState): SheetObject | undefined {
  const { editing, selectedObject, sheetId } = state;

  return selectedObject?.sheetId === sheetId &&
    !editing &&
    selectedObject.selection === getSelection(state)
    ? getActiveSheet(state).objects.find(({ id }) => id === selectedObject.id)
    : undefined;
}

/** From the selected cells, or from the ones around the active cell. */
export function insertChart(): void {
  const state = getState();
  const { workbook } = state.history.present;
  const sheet = getActiveSheet(state);
  const { active, ranges } = getSelection(state);
  const cells =
    ranges.length === 1 && isSingleCell(ranges[0])
      ? [getRegion(sheet, active)]
      : ranges;

  try {
    const chartCells = parseCells(
      workbook,
      sheet,
      cells.map((range) => getReferenceText(range)).join(','),
    );
    const { kind, series } = createSeries(workbook, chartCells);
    const geometry = getGeometry(workbook, sheet);
    const { columns, rows } = geometry;
    const { right, top } = chartCells.areas
      .map(({ range }) => range)
      .reduce(joinRanges);
    const width = Math.min(CHART_WIDTH, window.innerWidth - 2 * SCREEN_MARGIN);
    const id = createGUID();
    const object: SheetObject = {
      behavior: 'oneCell',
      chart: {
        source: createChart(kind, series, workbook.theme !== undefined),
      },
      id,
      kind: 'chart',
      ...placeObject(geometry, sheet, {
        height: Math.round(width * CHART_RATIO),
        width,
        x: columns.getOffset(right + 1) + CHART_GAP,
        y: rows.getOffset(top),
      }),
    };

    commitWorkbook(
      updateSheet(workbook, sheet.id, (item) => ({
        ...item,
        objects: [...item.objects, object],
      })),
    );
    selectObject(id, true);
    setState({ panel: 'chart' });
  } catch (error) {
    showError(error);
  }
}

/** Shows the options of a chart. */
export function openObject(object: SheetObject): void {
  if (canEditChart(object)) {
    setState({ panel: 'chart' });
  }
}

/** Place of an object from its rectangle on the sheet, in pixels. */
export function placeObject(
  { columns, rows }: Geometry,
  sheet: Sheet,
  { height, width, x, y }: Rect,
): Pick<SheetObject, 'changeCount' | 'columns' | 'rows'> {
  return {
    changeCount: sheet.changes?.length ?? 0,
    columns: getSpan(columns, x, width),
    rows: getSpan(rows, y, height),
  };
}

export function removeObject({ id }: SheetObject): void {
  edit((workbook, { id: sheetId }) =>
    updateSheet(workbook, sheetId, (sheet) => ({
      ...sheet,
      objects: sheet.objects.filter((object) => object.id !== id),
    })),
  );
}

/** Until the cells are selected again. */
export function selectObject(id: string | undefined, mustShow = false): void {
  const state = getState();

  setState({
    selectedObject:
      id === undefined
        ? undefined
        : {
            id,
            mustShow,
            selection: getSelection(state),
            sheetId: state.sheetId,
          },
  });
}

/** Changes the part of a chart, in the sheet that shows it. */
export function updateChart(
  object: SheetObject,
  change: (source: string, workbook: Workbook, sheet: Sheet) => string,
): void {
  edit((workbook, sheet) => {
    const oldSource = object.chart?.source ?? '';
    const source = change(oldSource, workbook, sheet);

    return source === oldSource
      ? workbook
      : replaceObject(workbook, sheet, { ...object, chart: { source } });
  });
}

/** Changes where an object is. */
export function updatePlace(
  object: SheetObject,
  place: ReturnType<typeof placeObject>,
): void {
  edit((workbook, sheet) =>
    replaceObject(workbook, sheet, { ...object, ...place }),
  );
}

function getSpan(axis: Axis, start: number, size: number): ObjectSpan {
  const [startEdge, endEdge] = [start, start + size].map((offset) => {
    const index = axis.getIndex(offset);

    return { index, offset: offset - axis.getOffset(index) };
  });

  return { end: endEdge, start: startEdge };
}

function replaceObject(
  workbook: Workbook,
  { id: sheetId }: Sheet,
  object: SheetObject,
): Workbook {
  return updateSheet(workbook, sheetId, (sheet) => ({
    ...sheet,
    objects: sheet.objects.map((item) =>
      item.id === object.id ? object : item,
    ),
  }));
}
