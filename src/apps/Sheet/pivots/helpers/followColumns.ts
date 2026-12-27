import { type PivotDefinition } from '../../types/PivotTable';
import { hasOnlyDates, isAddedGroup } from '../dateGroups';
import { type OpenedSource } from '../openSource';
import { setDateUnits } from '../setDateUnits';
import { makeUnique } from './uniqueNames';

/**
 * Finds the columns that have a new name by their place, and leaves out the ones that are gone.
 * A column that no longer has only dates loses its groups.
 */
export function followColumns(
  definition: PivotDefinition,
  { names, readColumn }: OpenedSource,
): PivotDefinition {
  const { columnNames } = definition;
  const { columns, dateGroups, filters, rows, values } =
    definition.dateGroups.reduce((result, { column }) => {
      const dates = readColumn(findName(column) ?? '');

      return dates && !hasOnlyDates(dates)
        ? setDateUnits(result, column, [])
        : result;
    }, definition);
  const addedNames = dateGroups
    .filter((group) => isAddedGroup(group) && findName(group.column))
    .map(({ name }) => name);
  /** Of the groups, which leave their name to a new column. */
  const newAddedNames = new Map(
    makeUnique(addedNames, names).map((name, index) => [
      addedNames[index],
      name,
    ]),
  );
  const takenNames = new Set(
    [...names, ...newAddedNames.values()].map((name) => name.toLowerCase()),
  );

  return {
    ...definition,
    columnNames: names,
    columns: follow(columns),
    dateGroups: follow(dateGroups).map((group) => ({
      ...group,
      column: findName(group.column) ?? group.column,
    })),
    filters: follow(filters),
    rows: follow(rows),
    values: follow(values),
  };

  function findName(name: string): string | undefined {
    const newName = names[columnNames.indexOf(name)] as string | undefined;
    const isRenamed =
      names.length === columnNames.length &&
      newName !== undefined &&
      !columnNames.includes(newName);

    return names.includes(name) ? name : isRenamed ? newName : undefined;
  }

  /** A caption goes when a column has it as its name. */
  function follow<Field extends { caption?: string; name: string }>(
    fields: readonly Field[],
  ): Field[] {
    return fields.flatMap((field) => {
      const name = newAddedNames.get(field.name) ?? findName(field.name);
      const caption = field.caption?.toLowerCase();

      return name === undefined
        ? []
        : [
            {
              ...field,
              name,
              ...(caption !== undefined &&
                caption !== name.toLowerCase() &&
                takenNames.has(caption) && { caption: undefined }),
            },
          ];
    });
  }
}
