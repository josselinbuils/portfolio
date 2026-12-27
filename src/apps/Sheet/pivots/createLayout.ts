import { formatValue } from '../formats/formatValue';
import {
  type PivotDefinition,
  type PivotField,
  type PivotLine,
  type PivotTable,
  type TypedCaption,
} from '../types/PivotTable';
import { type CellValue } from '../types/Workbook';
import { calculatePivot, getResult } from './calculatePivot';
import { getFieldCaption, getValueCaptions } from './captions';
import { type GroupZone } from './changeFields';
import { createLines, getShape } from './createLines';
import { getShownKeys } from './helpers/items';
import {
  type GroupLine,
  listColumnLines,
  listRowLines,
} from './helpers/listGroupLines';
import { type OpenedSource } from './openSource';
import { type CaptionOwner } from './setCaption';

export type PivotCell = {
  format?: string;
  /** Of a label under its group. */
  indent?: number;
  /** At the left, even for a number. */
  isRowLabel?: boolean;
  /** Of the name that it shows. */
  owner?: CaptionOwner;
  value?: CellValue;
};

export type PivotLayout = Pick<PivotTable, 'lines'> & {
  cells: readonly (readonly PivotCell[])[];
  /** Name and value of each one. */
  filters: readonly (readonly PivotCell[])[];
};

const CELL_COUNT_MAX = 500_000;
const EMPTY_TITLE = 'Pivot table';

/** @throws when it would have too many cells. */
export function createLayout(
  definition: PivotDefinition,
  source: OpenedSource,
  usesDates1904: boolean,
): PivotLayout {
  const { captions, columns, emptyValue, filters, layout, rows, values } =
    definition;
  const { headerCount, labelCount } = getShape(definition);
  const roots = calculatePivot(definition, source);
  const rowLines = listRowLines(roots.rows, source, definition);
  const columnLines = listColumnLines(roots.columns, source, definition);
  const height = headerCount + rowLines.length;
  const width = labelCount + columnLines.length;
  const valueCaptions = getValueCaptions(definition);
  const isCompact = layout === 'compact';
  const isMultiple = values.length > 1;

  if (width === 0) {
    return {
      cells: [[{ value: EMPTY_TITLE }]],
      filters: filters.map(getFilterCells),
      lines: {
        columns: [{ family: '', kind: 'label', path: [] }],
        rows: [{ family: '', kind: 'header', path: [] }],
      },
    };
  }
  if (height * width > CELL_COUNT_MAX) {
    throw new Error('This pivot table would have too many cells.');
  }
  const cells: PivotCell[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({})),
  );

  function getFilterCells(field: PivotField, index: number): PivotCell[] {
    const items = source.readColumn(field.name)?.items ?? new Map();
    const keys = [...(getShownKeys(field, items) ?? [])];

    return [
      getFieldCell('filters')(field, index),
      keys.length === 1
        ? { ...getLabel(field, keys[0]), isRowLabel: true }
        : { value: keys.length > 1 ? captions.several : captions.all },
    ];
  }

  function getLabel({ name }: PivotField, key: string): PivotCell {
    const { format, group, items } = source.readColumn(name) ?? {};
    const value = group?.labels.get(key) ?? items?.get(key) ?? captions.blank;

    return typeof value === 'number' ? { format, value } : { value };
  }

  function getFieldCell(zone: GroupZone) {
    return (field: PivotField, index: number): PivotCell => ({
      owner: { index, zone },
      value: getFieldCaption(field),
    });
  }

  function getTextCell(text: TypedCaption): PivotCell {
    return { owner: { text }, value: captions[text] };
  }

  function getValueCell(index: number): PivotCell {
    return { owner: { index, zone: 'values' }, value: valueCaptions[index] };
  }

  /** Name of the last group of a line, as it is shown. */
  function getGroupText(
    fields: readonly PivotField[],
    { nodes }: GroupLine,
  ): string {
    const last = nodes.length - 1;
    const { format = 'General', value } = getLabel(
      fields[last],
      nodes[last].key,
    );

    return formatValue(value, format, { usesDates1904 }).text;
  }

  /** Captions of the fields, over their labels. */
  function writeCaptions(): void {
    const rowCaptions = isCompact
      ? [getTextCell('rows')]
      : rows.map(getFieldCell('rows'));
    const columnCaptions = isCompact
      ? [getTextCell('columns')]
      : [
          ...columns.map(getFieldCell('columns')),
          ...(isMultiple ? [{ value: captions.values }] : []),
        ];

    rowCaptions.slice(0, rows.length).forEach((cell, index) => {
      cells[headerCount - 1][index] = cell;
    });
    if (columns.length > 0) {
      columnCaptions
        .slice(0, columnLines.length)
        .forEach((cell, index) => (cells[0][labelCount + index] = cell));

      if (rows.length > 0 && values.length === 1) {
        cells[0][0] = getValueCell(0);
      }
    } else if (headerCount > 1) {
      cells[0][labelCount] = { value: captions.values };
    }
  }

  function writeColumnLabels(line: GroupLine, index: number): void {
    const { kind, nodes, valueIndex = 0 } = line;
    const column = labelCount + index;
    const caption = isMultiple ? valueCaptions[valueIndex] : undefined;

    if (kind === 'grand') {
      cells[1][column] = caption
        ? { value: `${captions.total} ${caption}` }
        : getTextCell('grandTotal');
    } else if (kind === 'total') {
      cells[nodes.length][column] = {
        value: `${getGroupText(columns, line)} ${caption ?? captions.total}`,
      };
    } else {
      const first = countCommonNodes(columnLines[index - 1], line);

      nodes.slice(first).forEach(({ key }, offset) => {
        const depth = first + offset;
        cells[depth + 1][column] = getLabel(columns[depth], key);
      });
      if (caption !== undefined || columns.length === 0) {
        cells[headerCount - 1][column] = getValueCell(valueIndex);
      }
    }
  }

  function writeRowLabels(line: GroupLine, index: number): void {
    const { kind, nodes } = line;
    const rowCells = cells[headerCount + index];
    const last = nodes.length - 1;

    if (kind === 'grand') {
      rowCells[0] = { ...getTextCell('grandTotal'), isRowLabel: true };
    } else if (kind === 'total') {
      rowCells[isCompact ? 0 : last] = {
        ...(isCompact && { indent: last }),
        isRowLabel: true,
        value: `${getGroupText(rows, line)} ${captions.total}`,
      };
    } else if (nodes.length === 0) {
      if (labelCount > 0) {
        rowCells[0] = { ...getValueCell(0), isRowLabel: true };
      }
    } else {
      const first = isCompact
        ? last
        : countCommonNodes(rowLines[index - 1], line);

      nodes.slice(first).forEach(({ key }, offset) => {
        const depth = first + offset;
        rowCells[isCompact ? 0 : depth] = {
          ...getLabel(rows[depth], key),
          ...(isCompact && { indent: depth }),
          isRowLabel: true,
        };
      });
    }
  }

  function writeValues({ isBare, nodes }: GroupLine, index: number): void {
    const { totals } = nodes.at(-1) ?? roots.rows;

    columnLines.forEach(({ nodes: columnNodes, valueIndex }, columnIndex) => {
      if (valueIndex === undefined) {
        return;
      }
      const { calculation, format, name } = values[valueIndex];
      const result = totals.get(columnNodes.at(-1) ?? roots.columns)?.get(name);

      cells[headerCount + index][labelCount + columnIndex] = {
        format,
        ...(!isBare && {
          value: result ? getResult(result, calculation) : emptyValue,
        }),
      };
    });
  }

  writeCaptions();
  columnLines.forEach(writeColumnLabels);
  rowLines.forEach(writeRowLabels);
  rowLines.forEach(writeValues);

  return {
    cells,
    filters: filters.map(getFilterCells),
    lines: createLines(
      definition,
      rowLines.map(createLine),
      columnLines.map(createLine),
    ),
  };
}

/** Number of groups that a line shares with the one before, which already has their labels. */
function countCommonNodes(
  previousLine: GroupLine | undefined,
  { nodes }: GroupLine,
): number {
  const index = nodes.findIndex(
    (node, depth) => node !== previousLine?.nodes[depth],
  );

  return index === -1 ? nodes.length : index;
}

function createLine({
  kind,
  nodes,
  valueIndex,
}: GroupLine): Omit<PivotLine, 'family'> {
  return { kind, path: nodes.map(({ key }) => key), valueIndex };
}
