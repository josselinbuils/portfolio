/** Such as Table1[[#Headers],[Price]:[Count]]. */
export type TableReference = {
  /** First and last ones, all of them if missing. */
  columns?: [first: string, last: string];
  /** In lowercase, such as headers, the data if there are none. */
  parts: string[];
  /** The one around the cell if missing. */
  tableName?: string;
};

const ITEM = /\[((?:'.|[^'\]])*)\]/g;

export function parseTableReference(text: string): TableReference {
  const start = text.indexOf('[');
  let content = text.slice(start + 1, -1).trim();
  const parts: string[] = [];

  if (content.startsWith('@')) {
    parts.push('this row');
    content = content.slice(1);
  }
  const items = content.startsWith('[')
    ? [...content.matchAll(ITEM)].map(([, item]) => item)
    : [content];
  const columns: string[] = [];

  for (const item of items) {
    if (item.trim().startsWith('#')) {
      parts.push(item.trim().slice(1).toLowerCase());
    } else if (item) {
      columns.push(item.replaceAll(/'(.)/g, '$1'));
    }
  }
  return {
    columns:
      columns.length > 0
        ? [columns[0], columns[columns.length - 1]]
        : undefined,
    parts,
    tableName: start > 0 ? text.slice(0, start) : undefined,
  };
}
