import { type Border, type CellStyle } from '../../types/CellStyle';
import { type CellValue } from '../../types/Workbook';

export type PastedCell = {
  /** Such as 2 when it is merged with the next one. */
  columnSpan?: number;
  rowSpan?: number;
  /** Only when it comes from a spreadsheet. */
  style?: Partial<CellStyle>;
  text: string;
  /** Read from the text if missing. */
  value?: CellValue;
};

const CELLS_MAX = 200_000;
const BORDER_KINDS = ['dashed', 'dotted', 'double', 'solid'] as const;
const LINE_BREAK = '\uE000';
const PIXELS_PER_POINT = 4 / 3;

/** Of the names that Excel gives to some formats in its tables. */
const NUMBER_FORMATS = new Map([
  ['Fixed', '0.00'],
  ['Percent', '0.00%'],
  ['Scientific', '0.00E+00'],
  ['Short Date', 'mm-dd-yy'],
  ['Standard', '#,##0.00'],
]);

/**
 * Cells of a table copied from another spreadsheet, or from a web page, by row.
 * Gives nothing when there is no table.
 * @throws when it has too many cells.
 */
export function readHtmlTable(
  html: string,
): (PastedCell | undefined)[][] | undefined {
  const document = new DOMParser().parseFromString(html, 'text/html');
  const table = document.querySelector('table');

  if (!table) {
    return;
  }
  const isSpreadsheet =
    /urn:schemas-microsoft-com:office:excel|google-sheets-html-origin|data-sheets-/.test(
      html,
    );
  const classes = readClasses(document);
  const rows: (PastedCell | undefined)[][] = [...table.rows].map(() => []);
  let cellCount = 0;

  [...table.rows].forEach((row, rowIndex) => {
    let column = 0;

    for (const cell of row.cells) {
      // Taken by a cell of a row above
      while (column in rows[rowIndex]) {
        column++;
      }
      // 0 means all the next ones
      const rowSpan = Math.min(
        cell.rowSpan || Infinity,
        rows.length - rowIndex,
      );
      let colSpan = 1;

      while (colSpan < cell.colSpan && !(column + colSpan in rows[rowIndex])) {
        colSpan++;
      }
      cellCount += rowSpan * colSpan;

      if (cellCount > CELLS_MAX) {
        throw new Error('This table is too large to be pasted.');
      }
      const css = `${[...cell.classList].map((name) => classes.get(name) ?? '').join(';')};${cell.getAttribute('style') ?? ''}`;

      for (let y = 0; y < rowSpan; y++) {
        for (let x = 0; x < colSpan; x++) {
          rows[rowIndex + y][column + x] = undefined;
        }
      }
      rows[rowIndex][column] = {
        ...((colSpan > 1 || rowSpan > 1) && {
          columnSpan: colSpan,
          rowSpan,
        }),
        ...(isSpreadsheet && {
          style: readStyle(cell, css),
          value: readValue(cell),
        }),
        text: readText(cell),
      };
      column += colSpan;
    }
  });
  return rows;
}

function readBorder(declaration: CSSStyleDeclaration, side: string) {
  const style = declaration.getPropertyValue(`border-${side}-style`);
  const kind = BORDER_KINDS.find((name) => name === style);
  const width = declaration.getPropertyValue(`border-${side}-width`);

  return kind
    ? ({
        color:
          readColor(declaration.getPropertyValue(`border-${side}-color`)) ??
          '#000000',
        kind,
        width: Math.min(Math.max(Math.round(readPixels(width) ?? 1), 1), 3),
      } satisfies Border)
    : undefined;
}

/** Declarations of the classes, in which Excel gives the styles. */
function readClasses(document: Document): Map<string, string> {
  const classes = new Map<string, string>();

  for (const { textContent } of document.querySelectorAll('style')) {
    for (const [, name, css] of textContent.matchAll(
      /\.([\w-]+)\s*\{([^}]*)\}/g,
    )) {
      classes.set(name, css);
    }
  }
  return classes;
}

function readColor(color: string): string | undefined {
  const context = document.createElement('canvas').getContext('2d');

  if (!color || !context) {
    return;
  }
  // The context gives all the opaque colors in the same way
  context.fillStyle = color;
  const { fillStyle } = context;

  return typeof fillStyle === 'string' && fillStyle.startsWith('#')
    ? fillStyle
    : undefined;
}

function readNumberFormat(cell: Element, css: string): string | undefined {
  const googleFormat = readRecord(cell, 'data-sheets-numberformat')?.[2];

  if (typeof googleFormat === 'string') {
    return googleFormat;
  }
  const [, quoted, plain] =
    /mso-number-format:\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/.exec(css) ?? [];
  const format = (quoted || plain || '')
    // Excel gives some characters by their code, always in four digits
    .replaceAll(
      /\\(?:([\da-f]{4})|(.))/gi,
      (_, code: string | undefined, character: string) =>
        code ? String.fromCharCode(Number.parseInt(code, 16)) : character,
    )
    .trim();

  return NUMBER_FORMATS.get(format) ?? (format || undefined);
}

function readPixels(size: string): number | undefined {
  const [, number, unit] = /^([\d.]+)(pt|px)$/.exec(size) ?? [];

  return number
    ? Number(number) * (unit === 'pt' ? PIXELS_PER_POINT : 1)
    : undefined;
}

function readRecord(
  cell: Element,
  attribute: string,
): Record<number, unknown> | undefined {
  try {
    return JSON.parse(cell.getAttribute(attribute) ?? '') as Record<
      number,
      unknown
    >;
  } catch {
    // Another app gave something else
  }
}

function readStyle(cell: HTMLElement, css: string): Partial<CellStyle> {
  const { style: declaration } = document.createElement('td');
  declaration.cssText = css;

  const [fontFamily] = declaration.fontFamily.split(',');
  const fontSize = readPixels(declaration.fontSize);
  const { textAlign, textDecorationLine, verticalAlign } = declaration;
  const style: Partial<CellStyle> = {
    borderBottom: readBorder(declaration, 'bottom'),
    borderLeft: readBorder(declaration, 'left'),
    borderRight: readBorder(declaration, 'right'),
    borderTop: readBorder(declaration, 'top'),
    color: readColor(declaration.color),
    fill: readColor(declaration.backgroundColor),
    fontFamily: fontFamily.replaceAll(/["']/g, '').trim() || undefined,
    fontSize: fontSize && Math.round((fontSize / PIXELS_PER_POINT) * 10) / 10,
    format: readNumberFormat(cell, css),
    horizontal: (['center', 'left', 'right'] as const).find(
      (name) => name === textAlign,
    ),
    isBold:
      declaration.fontWeight === 'bold' || Number(declaration.fontWeight) > 500,
    isItalic: declaration.fontStyle === 'italic',
    isStruck: textDecorationLine.includes('line-through'),
    isUnderlined: textDecorationLine.includes('underline'),
    isWrapped: ['break-spaces', 'normal', 'pre-wrap'].includes(
      declaration.whiteSpace,
    ),
    vertical: (['bottom', 'middle', 'top'] as const).find(
      (name) => name === verticalAlign,
    ),
  };

  return Object.fromEntries(
    Object.entries<unknown>(style).filter(([, value]) => value !== undefined),
  );
}

function readText(cell: HTMLElement): string {
  const content = cell.cloneNode(true) as HTMLElement;

  content.querySelectorAll('br').forEach((element) => {
    element.replaceWith(LINE_BREAK);
  });
  return content.textContent
    .replaceAll(/\s+/g, ' ')
    .replaceAll(LINE_BREAK, '\n')
    .trim();
}

function readValue(cell: Element): CellValue | undefined {
  const number = Number(cell.getAttribute('x:num') || Number.NaN);

  if (Number.isFinite(number)) {
    return number;
  }
  const record = readRecord(cell, 'data-sheets-value');
  // The value is under the number of its kind
  const kind = Number(record?.[1]);
  const value = record?.[kind];

  if (kind === 4) {
    return Boolean(value);
  }
  return typeof value === 'number' || typeof value === 'string'
    ? value
    : undefined;
}
