import { getNewIndex } from '../../file/helpers/changes';
import { type Geometry } from '../../store/geometry';
import { type Axis } from '../../store/utils/axis';
import { type PrintSettings } from '../../types/PrintSettings';
import { type Range, type StructureChange } from '../../types/Workbook';
import { type Paper } from './getPaper';

/** Rows or columns, both ends included. */
export type Lines = { first: number; last: number };

/** In pixels of the paper, 96 per inch. */
export type PrintLayout = {
  /** Between the margins. */
  area: { height: number; width: number; x: number; y: number };
  height: number;
  pages: PrintPage[];
  scale: number;
  titles: Titles;
  width: number;
};

export type PrintPage = { columns: Lines; rows: Lines };

/** Lines repeated on the pages that come after them. */
export type Titles = { columns?: Lines; rows?: Lines };

/** Below, a sheet that the file does not scale takes several pages instead. */
const AUTO_SCALE_MIN = 0.5;
export const PIXELS_PER_INCH = 96;
/** Below, a page is turned to show more columns. */
const PORTRAIT_SCALE_MIN = 0.85;
const SCALE_MIN_PERCENT = 10;
/** What the titles can take of a page. */
const TITLES_PART_MAX = 0.5;

/** Cuts ranges into pages. */
export function createLayout(
  { columns, rows }: Geometry,
  ranges: readonly Range[],
  titles: Titles,
  settings: PrintSettings,
  paper: Paper,
  changes: readonly StructureChange[] = [],
): PrintLayout {
  const { breaks, fit, isOverFirst, margins } = settings;
  const [bottom, left, right, top] = [
    margins.bottom,
    margins.left,
    margins.right,
    margins.top,
  ].map((margin) => margin * PIXELS_PER_INCH);
  const parts = ranges.map((range) => ({
    columns: { first: range.left, last: range.right },
    rows: { first: range.top, last: range.bottom },
  }));
  const longSide = paper.height * PIXELS_PER_INCH;
  const shortSide = paper.width * PIXELS_PER_INCH;
  const contentWidth = Math.max(
    ...parts.map((part) => getLength(columns, part.columns)),
  );
  const isTurned =
    (settings.orientation ??
      ((shortSide - left - right) / contentWidth < PORTRAIT_SCALE_MIN
        ? 'landscape'
        : 'portrait')) === 'landscape';
  const height = isTurned ? shortSide : longSide;
  const width = isTurned ? longSide : shortSide;
  const area = {
    height: height - bottom - top,
    width: width - left - right,
    x: left,
    y: top,
  };
  const columnTitles = getTitles(columns, titles.columns, area.width);
  const rowTitles = getTitles(rows, titles.rows, area.height);

  const cut = (scale: number, hasBreaks: boolean) =>
    parts.map((part) => ({
      columns: cutLines(
        columns,
        part.columns,
        area.width / scale,
        columnTitles,
        hasBreaks ? moveBreaks(breaks.columns, 'column', changes) : [],
      ),
      rows: cutLines(
        rows,
        part.rows,
        area.height / scale,
        rowTitles,
        hasBreaks ? moveBreaks(breaks.rows, 'row', changes) : [],
      ),
    }));

  let scale = settings.scale ?? 1;

  if (fit) {
    let percent = 100;

    while (
      percent > SCALE_MIN_PERCENT &&
      cut(percent / 100, false).some(
        (pages) =>
          pages.columns.length > (fit.width || Infinity) ||
          pages.rows.length > (fit.height || Infinity),
      )
    ) {
      percent--;
    }
    scale = percent / 100;
  } else if (settings.scale === undefined && breaks.columns.length === 0) {
    const fitScale =
      area.width / (contentWidth + getLength(columns, columnTitles));

    scale = fitScale < AUTO_SCALE_MIN ? 1 : Math.min(fitScale, 1);
  }
  // Even the largest line is on a single page
  scale = Math.min(
    scale,
    ...parts.flatMap((part) => [
      area.width /
        (getLargest(columns, part.columns) + getLength(columns, columnTitles)),
      area.height / (getLargest(rows, part.rows) + getLength(rows, rowTitles)),
    ]),
  );

  return {
    area,
    height,
    pages: cut(scale, !fit).flatMap((pages) =>
      isOverFirst
        ? pages.rows.flatMap((pageRows) =>
            pages.columns.map((pageColumns) => ({
              columns: pageColumns,
              rows: pageRows,
            })),
          )
        : pages.columns.flatMap((pageColumns) =>
            pages.rows.map((pageRows) => ({
              columns: pageColumns,
              rows: pageRows,
            })),
          ),
    ),
    scale,
    titles: { columns: columnTitles, rows: rowTitles },
    width,
  };
}

export function getLength(axis: Axis, lines: Lines | undefined): number {
  return lines
    ? axis.getOffset(lines.last + 1) - axis.getOffset(lines.first)
    : 0;
}

/** The titles that come on a page, unless it already has them. */
export function getPageTitles(
  { first }: Lines,
  titles: Lines | undefined,
): Lines | undefined {
  return titles && first > titles.last ? titles : undefined;
}

function cutLines(
  axis: Axis,
  { first, last }: Lines,
  room: number,
  titles: Lines | undefined,
  breaks: readonly number[],
): Lines[] {
  const pages: Lines[] = [];
  let start = first;

  while (start <= last) {
    const page = { first: start, last };
    // The sizes are not always exact once scaled
    const pageRoom = room - getLength(axis, getPageTitles(page, titles)) + 0.01;
    const end = axis.getIndex(axis.getOffset(start) + pageRoom);
    const pageStart = start;
    const nextBreak = Math.min(...breaks.filter((index) => index > pageStart));

    page.last = Math.min(Math.max(end - 1, start), nextBreak - 1, last);
    start = page.last + 1;

    if (getLength(axis, page) > 0) {
      pages.push(page);
    }
  }
  return pages;
}

function getLargest(axis: Axis, { first, last }: Lines): number {
  let largest = 0;

  for (let index = first; index <= last; index++) {
    largest = Math.max(largest, axis.getSize(index));
  }
  return largest;
}

/** None if they would leave too little room to the other lines. */
function getTitles(
  axis: Axis,
  titles: Lines | undefined,
  room: number,
): Lines | undefined {
  return getLength(axis, titles) > room * TITLES_PART_MAX ? undefined : titles;
}

function moveBreaks(
  breaks: readonly number[],
  axis: StructureChange['axis'],
  changes: readonly StructureChange[],
): number[] {
  return breaks.flatMap((index) => getNewIndex(index, axis, changes) ?? []);
}
