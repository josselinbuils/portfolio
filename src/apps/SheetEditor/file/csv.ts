const BYTE_ORDER_MARK = '\ufeff';
/** First line that names the separator, which Excel accepts. */
const HEADER = /^sep=(.)(?:\r\n?|\n|$)/i;
const SEPARATORS = [',', ';', '\t', '|'];

/** What is between the cells of a line. */
export function getSeparator(text: string): string {
  const content = removeMark(text);

  return HEADER.exec(content)?.[1] ?? findSeparator(content);
}

export function parseCsv(text: string): string[][] {
  const content = removeMark(text);
  const separator = getSeparator(text);
  const cell = createCellPattern(separator);
  const rows: string[][] = [[]];
  cell.lastIndex = HEADER.exec(content)?.[0].length ?? 0;

  while (cell.lastIndex < content.length) {
    const [, quoted, plain, end] = cell.exec(content) as unknown as [
      string,
      string | undefined,
      string,
      string,
    ];

    rows[rows.length - 1].push(
      quoted === undefined ? plain : quoted.replaceAll('""', '"') + plain,
    );

    if (end === separator) {
      if (cell.lastIndex === content.length) {
        rows[rows.length - 1].push('');
      }
    } else if (cell.lastIndex < content.length) {
      rows.push([]);
    }
  }
  return rows[0].length === 0 ? [] : rows;
}

/** Starts with the mark that Excel needs to read the accents. */
export function writeCsv(
  rows: readonly (readonly string[])[],
  separator = ',',
): string {
  const lines = rows.map((row) =>
    row
      .map((text) =>
        /["\r\n]|^\s|\s$/.test(text) || text.includes(separator)
          ? `"${text.replaceAll('"', '""')}"`
          : text,
      )
      .join(separator),
  );

  return BYTE_ORDER_MARK + lines.map((line) => `${line}\r\n`).join('');
}

/** A cell between quotes or not, and what ends it. */
function createCellPattern(separator: string): RegExp {
  const end = `\\${separator}`;

  return new RegExp(
    `(?:"((?:[^"]|"")*)(?:"|$))?([^${end}\\r\\n]*)(${end}|\\r\\n?|\\n|$)`,
    'y',
  );
}

/** The one that cuts the first lines in the most cells, all in the same number. */
function findSeparator(content: string): string {
  const lines = content
    .slice(0, 10_000)
    .replace(/"[^"]*"/g, '')
    .split(/\r\n?|\n/)
    .slice(0, 10)
    .filter((line) => line !== '');
  const getScore = (separator: string): number => {
    const counts = lines.map((line) => line.split(separator).length - 1);
    const first = counts.at(0) ?? 0;

    return counts.every((count) => count === first) ? first * 100 : first;
  };

  return SEPARATORS.reduce((best, separator) =>
    getScore(separator) > getScore(best) ? separator : best,
  );
}

function removeMark(text: string): string {
  return text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text;
}
