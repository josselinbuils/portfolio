import {
  type PivotDefinition,
  type PivotField,
  type PivotLine,
} from '../../types/PivotTable';
import { type PivotNode } from '../calculatePivot';
import { type OpenedSource } from '../openSource';
import { sortKeys } from './items';

/** Row or column with its place in the groups of records. */
export type GroupLine = Pick<PivotLine, 'kind' | 'valueIndex'> & {
  /** Whether it has no number, as they are under its own lines. */
  isBare?: boolean;
  nodes: readonly PivotNode[];
};

const GRAND_LINE: GroupLine = { kind: 'grand', nodes: [] };

export function listColumnLines(
  root: PivotNode,
  source: OpenedSource,
  { columns, hasGrandColumn, values }: PivotDefinition,
): GroupLine[] {
  const lines: GroupLine[] =
    columns.length === 0
      ? [{ kind: 'item', nodes: [] }]
      : [
          ...listLines(root, source, columns, {
            hasGroupLines: false,
            hasTotalLines: true,
          }),
          ...(hasGrandColumn ? [GRAND_LINE] : []),
        ];

  if (values.length === 0) {
    return columns.length === 0 ? [] : lines;
  }
  return lines.flatMap((line) =>
    values.map((_, valueIndex) => ({ ...line, valueIndex })),
  );
}

export function listRowLines(
  root: PivotNode,
  source: OpenedSource,
  {
    areSubtotalsBelow = false,
    hasGrandRow,
    layout,
    rows,
    values,
  }: PivotDefinition,
): GroupLine[] {
  if (rows.length === 0) {
    return values.length > 0 ? [{ kind: 'item', nodes: [] }] : [];
  }
  return [
    ...listLines(root, source, rows, {
      hasGroupLines: layout !== 'tabular',
      hasTotalLines: layout === 'tabular' || areSubtotalsBelow,
    }),
    ...(hasGrandRow ? [GRAND_LINE] : []),
  ];
}

function listLines(
  { children }: PivotNode,
  source: OpenedSource,
  fields: readonly PivotField[],
  options: { hasGroupLines: boolean; hasTotalLines: boolean },
  parents: readonly PivotNode[] = [],
): GroupLine[] {
  const field = fields[parents.length];
  const { hasGroupLines, hasTotalLines } = options;
  const keys = sortKeys(
    children.keys(),
    source.readColumn(field.name)?.items ?? new Map(),
    field,
  );

  return keys.flatMap((key): GroupLine[] => {
    const node = children.get(key) as PivotNode;
    const nodes = [...parents, node];

    if (nodes.length === fields.length) {
      return [{ kind: 'item', nodes }];
    }
    return [
      ...(hasGroupLines
        ? [
            {
              isBare: field.hasNoSubtotals === true || hasTotalLines,
              kind: 'group' as const,
              nodes,
            },
          ]
        : []),
      ...listLines(node, source, fields, options, nodes),
      ...(hasTotalLines && !field.hasNoSubtotals
        ? [{ kind: 'total' as const, nodes }]
        : []),
    ];
  });
}
