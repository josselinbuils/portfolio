import {
  type PivotDefinition,
  type PivotField,
  type PivotLine,
  type PivotTable,
} from '../types/PivotTable';

type Shape = {
  /** Rows of headers over the numbers. */
  headerCount: number;
  /** Columns of labels beside them. */
  labelCount: number;
};

/** Adds the headers and the labels to the rows and columns of a pivot table. */
export function createLines(
  definition: PivotDefinition,
  rows: readonly Omit<PivotLine, 'family'>[],
  columns: readonly Omit<PivotLine, 'family'>[],
): PivotTable['lines'] {
  const { headerCount, labelCount } = getShape(definition);
  /** Grouped dates do not look like the dates themselves. */
  const getFieldFamily = ({ name }: PivotField): string[] => [
    name,
    ...definition.dateGroups.flatMap((group) =>
      group.name === name ? group.unit : [],
    ),
  ];
  const addFamily =
    (fields: readonly PivotField[]) =>
    ({ kind, path, valueIndex }: Omit<PivotLine, 'family'>): PivotLine => {
      const names = fields.slice(0, path.length).flatMap(getFieldFamily);
      const value =
        valueIndex === undefined ? undefined : definition.values[valueIndex];

      return {
        family: JSON.stringify([kind, names, value?.calculation, value?.name]),
        kind,
        path,
        valueIndex,
      };
    };

  return {
    columns: [
      ...createEdge('label', labelCount).map((line) => ({
        ...line,
        family: `${definition.layout} ${line.family}`,
      })),
      ...columns.map(addFamily(definition.columns)),
    ],
    rows: [
      ...createEdge('header', headerCount),
      ...rows.map(addFamily(definition.rows)),
    ],
  };
}

/** Like Excel, which leaves out what has nothing to say. */
export function getShape({
  columns,
  hasValuesRow,
  layout,
  rows,
  values,
}: PivotDefinition): Shape {
  const isMultiple = values.length > 1;

  return {
    headerCount:
      columns.length > 0
        ? columns.length + (isMultiple ? 2 : 1)
        : isMultiple && hasValuesRow
          ? 2
          : 1,
    labelCount:
      rows.length === 0
        ? Number(columns.length > 0 && values.length === 1)
        : layout === 'compact'
          ? 1
          : rows.length,
  };
}

function createEdge(kind: 'header' | 'label', count: number): PivotLine[] {
  return Array.from({ length: count }, (_, index) => ({
    family: `${kind} ${index}`,
    kind,
    path: [],
  }));
}
