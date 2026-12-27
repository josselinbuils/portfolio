export type PDFDictionary = Map<string, PDFValue>;

/** The strings are the names, the numbers and the texts as they are written in the file. */
export type PDFValue = PDFDictionary | PDFReference | PDFValue[] | string;

const TOKEN =
  /[\0\t\n\f\r ]*(?:(?<reference>\d+) \d+ R\b|(?<token><<|>>|[[\]]|\/?[^\0\t\n\f\r <>[\]()/]+|\/|<[^<>]*>|\((?:[^\\()]+|\\[^])*\)))[\0\t\n\f\r ]*/y;

/** Refers to an object of the file by its number. */
export class PDFReference {
  constructor(readonly number: number) {}
}

/**
 * Reads a value as PDFium writes it, where a parenthesis inside a text always
 * comes after a backslash. `position` is where what follows it starts, and the
 * end of the text if there is not the whole value.
 */
export function parsePDFValue(text: string): {
  position: number;
  value: PDFValue;
} {
  const token = new RegExp(TOKEN);
  const parents: { key?: string; value: PDFDictionary | PDFValue[] }[] = [];

  while (token.lastIndex < text.length) {
    const groups = token.exec(text)?.groups;

    if (!groups) {
      break;
    }
    let value: PDFValue | undefined;

    if (groups.reference) {
      value = new PDFReference(Number(groups.reference));
    } else if (groups.token === '<<') {
      parents.push({ value: new Map() });
    } else if (groups.token === '[') {
      parents.push({ value: [] });
    } else if (groups.token === '>>' || groups.token === ']') {
      value = parents.pop()?.value;
    } else {
      value = groups.token;
    }
    const parent = parents.at(-1);

    if (value === undefined) {
      continue;
    }
    if (!parent) {
      return { position: token.lastIndex, value };
    }
    if (Array.isArray(parent.value)) {
      parent.value.push(value);
    } else if (parent.key === undefined) {
      parent.key = (value as string).slice(1);
    } else {
      parent.value.set(parent.key, value);
      parent.key = undefined;
    }
  }
  return { position: text.length, value: 'null' };
}

/** As it is written in a file. */
export function writePDFValue(value: PDFValue): string {
  if (value instanceof PDFReference) {
    return `${value.number} 0 R`;
  }
  if (Array.isArray(value)) {
    return `[${value.map(writePDFValue).join(' ')}]`;
  }
  if (value instanceof Map) {
    return `<<${[...value]
      .map(([key, item]) => `/${key} ${writePDFValue(item)}`)
      .join('')}>>`;
  }
  return value;
}
