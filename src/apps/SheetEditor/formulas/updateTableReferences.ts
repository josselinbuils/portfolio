import { replaceTokens } from './helpers/replaceTokens';

export type TableUpdate = {
  /** New name of the columns, by previous one in lowercase. */
  columns: ReadonlyMap<string, string>;
  name: string;
};

const COLUMN = /\[(@?)((?:'.|[^'[\]])+)\]/g;

/** The formula with the new names of the tables and of their columns. */
export function updateTableReferences(
  formula: string,
  /** By previous name of the table, in lowercase. */
  updates: ReadonlyMap<string, TableUpdate>,
  /** Of the table around the formula, which the references can omit. */
  homeName = '',
): string {
  return replaceTokens(formula, ({ text, type }) => {
    const [name] = text.split('[');
    const update = updates.get((name || homeName).toLowerCase());

    if (!update || (type !== 'name' && type !== 'table')) {
      return undefined;
    }
    const columns = text
      .slice(name.length)
      .replace(COLUMN, (match, sign: string, column: string) => {
        const newName = update.columns.get(
          column.replace(/'(.)/g, '$1').toLowerCase(),
        );

        return newName === undefined
          ? match
          : `[${sign}${newName.replace(/['#@[\]]/g, "'$&")}]`;
      });

    return (name && update.name) + columns;
  });
}
