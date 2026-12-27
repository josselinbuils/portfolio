import { removePhrases } from '../../edit/redaction/removePhrases';
import { decodeHex } from './decoders';
import { getUsedNumbers } from './getUsedNumbers';
import { toLatin1 } from './latin1';
import { type ObjectFile } from './ObjectFile';
import { PDFReference, type PDFValue } from './parsePDFValue';
import { readStream } from './readStream';

const MAX_LEFT_TEXTS = 3;
const SCRIPT = /\/JS (\d+) \d+ R\b/g;
const TEXT = /\((?:[^\\()]+|\\[^])*\)|<[\da-f\s]+>/gi;
/** What describes a part of the pages, or a group of them. */
const DESCRIPTION_KEYS = new Set(['ActualText', 'Alt', 'E', 'P']);
/** Of an article. */
const INFO_KEYS = new Set(['Author', 'Keywords', 'Subject', 'Title']);
/** Of a font, which no longer works without them. */
const FONT_KEYS = new Set(['CharSet', 'Ordering', 'Registry']);
const ESCAPED_CHARACTERS: Record<string, string> = {
  '\n': '',
  '\r': '',
  '\r\n': '',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};

/**
 * Takes out what repeats some phrases out of sight: the descriptions of the
 * content, the names of the layers, the data of other apps. Gives some of the
 * other texts that still repeat them. `readableFile` is the same file when it
 * is not encrypted.
 */
export async function cleanTexts(
  file: ObjectFile,
  readableFile: ObjectFile,
  phrases: string[][],
): Promise<string[]> {
  const root = file.trailer.get('Root') as PDFValue;
  const leftTexts = new Set<string>();
  const isRepeating = (text: string) => removePhrases(text, phrases) !== text;

  /** Goes through an object in both files. */
  const clean = (value?: PDFValue, readableValue?: PDFValue): void => {
    if (Array.isArray(readableValue) && Array.isArray(value)) {
      // The colours of a picture
      if (readableValue[0] !== '/Indexed') {
        readableValue.forEach((item, index) => cleanItem(item, value[index]));
      }
    } else if (readableValue instanceof Map && value instanceof Map) {
      for (const [key, item] of readableValue) {
        const isDescribed =
          DESCRIPTION_KEYS.has(key) ||
          (key === 'T' && readableValue.has('S')) ||
          (INFO_KEYS.has(key) && !readableValue.has('Parent'));

        if (FONT_KEYS.has(key)) {
          continue;
        }
        cleanItem(item, value.get(key), () => {
          if (key === 'Name') {
            value.set(key, '()');
          } else if (isDescribed) {
            value.delete(key);
          }
          return key === 'Name' || isDescribed;
        });
      }
    }
  };
  const cleanItem = (
    item: PDFValue,
    writtenItem?: PDFValue,
    remove?: () => boolean,
  ) => {
    if (typeof item !== 'string') {
      clean(writtenItem, item);
    } else if (/^[(<]/.test(item)) {
      const text = readText(item);

      if (isRepeating(text) && !remove?.()) {
        leftTexts.add(text);
      }
    }
  };

  file.getDictionary(root)?.delete('PieceInfo');

  if (phrases.length === 0) {
    return [];
  }

  for (const number of getUsedNumbers(file, [root])) {
    const source = readableFile.getSource(number);

    for (const [, script] of source?.matchAll(SCRIPT) ?? []) {
      const data = await readStream(readableFile, Number(script));
      const text = data ? decode(toLatin1(data)) : '';

      if (isRepeating(text)) {
        leftTexts.add(text);
      }
    }
    if (
      source === undefined ||
      source.match(TEXT)?.some((text) => isRepeating(readText(text)))
    ) {
      clean(
        file.resolve(new PDFReference(number)),
        readableFile.resolve(new PDFReference(number)),
      );
    }
  }
  return [...leftTexts].slice(0, MAX_LEFT_TEXTS);
}

/** From one character for each byte. */
function decode(bytes: string): string {
  const encoding = bytes.startsWith('\xfe\xff')
    ? 'utf-16be'
    : bytes.startsWith('\xef\xbb\xbf')
      ? 'utf-8'
      : 'latin1';

  return new TextDecoder(encoding).decode(
    Uint8Array.from(bytes, (character) => character.charCodeAt(0)),
  );
}

/** From a text as it is written in the file. */
function readText(value: string): string {
  return decode(
    value.startsWith('<')
      ? toLatin1(decodeHex(value.slice(1)))
      : value
          .slice(1, -1)
          .replaceAll(/\\([0-7]{1,3}|\r\n|[^])/g, (_, code: string) =>
            /^\d/.test(code)
              ? String.fromCharCode(Number.parseInt(code, 8) % 256)
              : (ESCAPED_CHARACTERS[code] ?? code),
          ),
  );
}
