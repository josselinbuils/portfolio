import { createFile } from '../../file/createFile';
import { getSeparator, parseCsv } from '../../file/csv';
import { readFile } from '../../file/readFile';
import { parseInput } from '../../formats/parseInput';
import { type CellValue, type Workbook } from '../../types/Workbook';
import { type SheetDocument } from '../useSheetStore';
import { type CellChange, setCells, updateSheet } from '../utils/cells';
import { createStyleList } from '../utils/styles';
import { getFileText } from './getFileText';

export const TEXT_FILE = /\.(csv|tsv|txt)$/i;

/** Longer integers are shown with an exponent, unless their format tells otherwise. */
const SHOWN_DIGITS_MAX = 11;
/** Digits that a number keeps when it is written back. */
const PLAIN_NUMBER = /^-?(?:0|[1-9]\d{0,14})(?:\.(\d{1,15}))?$/;

export async function createDocument(
  data: Uint8Array<ArrayBuffer>,
  name: string,
  origin: Pick<SheetDocument, 'handle' | 'link' | 'separator'> = {},
): Promise<SheetDocument> {
  // A document that comes from a text file is stored as a zip file too
  const isZip = data[0] === 0x50 && data[1] === 0x4b;

  if (isZip || !TEXT_FILE.test(name)) {
    const file = await readFile(data);

    return { ...origin, file, name, workbook: file.workbook };
  }
  const file = await createFile();
  const text = decode(data);
  const separator = getSeparator(text);

  return {
    ...origin,
    file,
    name,
    separator,
    workbook: fillWorkbook(file.workbook, parseCsv(text), separator),
  };
}

function decode(data: Uint8Array): string {
  const isUtf16 = data[0] === 0xff && data[1] === 0xfe;

  try {
    return new TextDecoder(isUtf16 ? 'utf-16le' : 'utf-8', {
      fatal: true,
    }).decode(data);
  } catch {
    // Excel still writes this one
    return new TextDecoder('windows-1252').decode(data);
  }
}

function fillWorkbook(
  workbook: Workbook,
  rows: string[][],
  separator: string,
): Workbook {
  const [sheet] = workbook.sheets;
  const { addStyle, styles } = createStyleList(workbook.styles);
  const styleIndexes = new Map<string, number>([['General', 0]]);

  function getStyleIndex(format: string): number {
    let styleIndex = styleIndexes.get(format);

    if (styleIndex === undefined) {
      styleIndex = addStyle({ ...styles[0], format });
      styleIndexes.set(format, styleIndex);
    }
    return styleIndex;
  }

  const changes = rows.flatMap((texts, row) =>
    texts.flatMap((text, column): CellChange[] => {
      const { format, value } = readText(text, separator);

      return value === undefined
        ? []
        : [
            {
              cell: { styleIndex: getStyleIndex(format), value },
              position: { column, row },
            },
          ];
    }),
  );
  const filledWorkbook = updateSheet(workbook, sheet.id, () =>
    setCells(sheet, changes),
  );

  return { ...filledWorkbook, styles };
}

/** Only makes a number or a date of a text that will be written back as it is. */
function readText(
  text: string,
  separator: string,
): { format: string; value?: CellValue } {
  if (text === '') {
    return { format: 'General' };
  }
  const [plainText, decimals] = PLAIN_NUMBER.exec(text) ?? [];
  const { format: inputFormat = 'General', value } = plainText
    ? {
        format: decimals
          ? `0.${'0'.repeat(decimals.length)}`
          : text.length > SHOWN_DIGITS_MAX
            ? '0'
            : 'General',
        value: Number(text),
      }
    : parseInput(text, { usesDates1904: false });
  const format = [inputFormat, 'General'].find(
    (item) => getFileText(value, item, separator) === text,
  );

  return format === undefined
    ? { format: 'General', value: text }
    : { format, value };
}
