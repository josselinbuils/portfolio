import { formatValue } from '../../formats/formatValue';
import { getLocale } from '../../formats/helpers/getLocale';
import {
  fail,
  isError,
  limitText,
  parseNumber,
  type Scalar,
  TEXT_LENGTH_MAX,
  toNumber,
  toText,
  type Value,
} from '../helpers/values';
import {
  define,
  each,
  forEachValue,
  type FunctionDefinitions,
  getTopLeft,
  isList,
} from './define';
import { readTextFormat } from './helpers/readTextFormat';
import { round } from './helpers/rounding';
import { findPattern } from './helpers/wildcards';

/** The 256 characters that CHAR and CODE know, by number. */
const CHARACTERS = new TextDecoder('windows-1252').decode(
  Uint8Array.from({ length: 256 }, (_, index) => index),
);

export const TEXT_FUNCTIONS: FunctionDefinitions = {
  CHAR: define(
    'number',
    'Character that has a number, from 1 to 255',
    each(['number'], (value) => {
      const index = Math.trunc(value);

      return index >= 1 && index < 256 ? CHARACTERS[index] : fail('#VALUE!');
    }),
  ),
  CLEAN: define(
    'text',
    'Removes the characters that cannot be printed',
    each(['text'], (text) =>
      // oxlint-disable-next-line eslint/no-control-regex -- they are the ones to remove
      text.replaceAll(/[\u0000-\u001F]/g, ''),
    ),
  ),
  CODE: define(
    'text',
    'Number of the first character',
    each(['text'], (text) => {
      if (!text) {
        fail('#VALUE!');
      }
      const index = CHARACTERS.indexOf(text[0]);

      return index < 0 ? CHARACTERS.indexOf('?') : index;
    }),
  ),
  CONCAT: define('text, …', 'Joins texts and ranges', (values) =>
    limitText(getTexts(values).join('')),
  ),
  CONCATENATE: define('text, …', 'Joins texts', (values, evaluator) =>
    evaluator.lift(values, (...scalars) =>
      limitText(scalars.map(toText).join('')),
    ),
  ),
  DOLLAR: define(
    'number, [decimals]',
    'Text of a number of dollars',
    each(['number', 'number?'], (value, decimals = 2) => {
      const format = `$${getNumberFormat(decimals)}`;

      return formatText(round(value, decimals), `${format};(${format})`);
    }),
  ),
  EXACT: define(
    'text, other_text',
    'TRUE if two texts are the same, with the same case',
    each(['text', 'text'], (text, otherText) => text === otherText),
  ),
  FIND: define(
    'searched_text, text, [start]',
    'Rank of a text in another one, with the same case',
    each(['text', 'text', 'number?'], (searchedText, text, start) =>
      getRank(text.indexOf(searchedText, getStart(text, start))),
    ),
  ),
  FIXED: define(
    'number, [decimals], [has_no_commas]',
    'Text of a rounded number',
    each(
      ['number', 'number?', 'boolean?'],
      (value, decimals = 2, hasNoCommas = false) => {
        const format = getNumberFormat(decimals);

        return formatText(
          round(value, decimals),
          hasNoCommas ? format.replace('#,##', '') : format,
        );
      },
    ),
  ),
  LEFT: define(
    'text, [count]',
    'First characters of a text',
    each(['text', 'number?'], (text, count = 1) =>
      text.slice(0, getCount(count)),
    ),
  ),
  LEN: define(
    'text',
    'Number of characters',
    each(['text'], ({ length }) => length),
  ),
  LOWER: define(
    'text',
    'Text in lowercase',
    each(['text'], (text) => text.toLowerCase()),
  ),
  MID: define(
    'text, start, count',
    'Characters in the middle of a text',
    each(['text', 'number', 'number'], (text, start, count) => {
      const index = getCount(start - 1);

      return text.slice(index, index + getCount(count));
    }),
  ),
  PROPER: define(
    'text',
    'Text with a capital at the start of each word',
    each(['text'], (text) =>
      text
        .toLowerCase()
        .replaceAll(
          /\p{L}+/gu,
          (word) => word[0].toUpperCase() + word.slice(1),
        ),
    ),
  ),
  REPLACE: define(
    'text, start, count, new_text',
    'Replaces some characters by their place',
    each(
      ['text', 'number', 'number', 'text'],
      (text, start, count, newText) => {
        const index = getCount(start - 1);

        return (
          text.slice(0, index) + newText + text.slice(index + getCount(count))
        );
      },
    ),
  ),
  REPT: define(
    'text, count',
    'Repeats a text',
    each(['text', 'number'], (text, count) =>
      text.length * getCount(count) > TEXT_LENGTH_MAX
        ? fail('#VALUE!')
        : text.repeat(getCount(count)),
    ),
  ),
  RIGHT: define(
    'text, [count]',
    'Last characters of a text',
    each(['text', 'number?'], (text, count = 1) =>
      text.slice(Math.max(text.length - getCount(count), 0)),
    ),
  ),
  SEARCH: define(
    'searched_text, text, [start]',
    'Rank of a text in another one, whatever the case, where * and ? are wildcards',
    each(['text', 'text', 'number?'], (searchedText, text, start) =>
      getRank(findPattern(text, searchedText, getStart(text, start))),
    ),
  ),
  SUBSTITUTE: define(
    'text, old_text, new_text, [occurrence]',
    'Replaces a text by another one',
    each(
      ['text', 'text', 'text', 'number?'],
      (text, oldText, newText, occurrence) => {
        if (occurrence !== undefined && occurrence < 1) {
          fail('#VALUE!');
        }
        if (!oldText) {
          return text;
        }
        const parts = text.split(oldText);

        if (occurrence === undefined) {
          return limitText(parts.join(newText));
        }
        const count = Math.trunc(occurrence);

        return count < parts.length
          ? parts.slice(0, count).join(oldText) +
              newText +
              parts.slice(count).join(oldText)
          : text;
      },
    ),
  ),
  T: define(
    'value',
    'The value if it is a text, or an empty text',
    ([value]) => {
      const first = getTopLeft(value);

      return isError(first) || typeof first === 'string' ? first : '';
    },
  ),
  TEXT: define(
    'value, format',
    'Text of a value with a number format',
    each(['value', 'text'], function format(value, code) {
      return formatText(
        typeof value === 'string'
          ? (parseNumber(value, this.usesDates1904) ?? value)
          : (value ?? 0),
        readTextFormat(code, getLocale()),
        this.usesDates1904,
      );
    }),
  ),
  TEXTJOIN: define(
    'separator, skips_empty, text, …',
    'Joins texts and ranges with a separator',
    ([separator, skipsEmpty, ...values], evaluator) => {
      const separatorText = toText(evaluator.toSingle(separator));
      const isSkipping = Boolean(evaluator.toSingle(skipsEmpty));
      const texts = values.flatMap((value) =>
        evaluator.toMatrix(value).flat().map(toText),
      );

      return limitText(
        (isSkipping ? texts.filter(Boolean) : texts).join(separatorText),
      );
    },
  ),
  TRIM: define(
    'text',
    'Text without the spaces that are not between two words',
    each(['text'], (text) => text.split(' ').filter(Boolean).join(' ')),
  ),
  UPPER: define(
    'text',
    'Text in uppercase',
    each(['text'], (text) => text.toUpperCase()),
  ),
  VALUE: define(
    'text',
    'Number written in a text',
    each(['value'], function convertToNumber(value) {
      return typeof value === 'boolean'
        ? fail('#VALUE!')
        : toNumber(value, this.usesDates1904);
    }),
  ),
};

function formatText(
  value: NonNullable<Scalar>,
  format: string,
  usesDates1904 = false,
): string {
  return formatValue(value, format, { isExact: true, usesDates1904 }).text;
}

function getCount(value: number): number {
  return value >= 0 ? Math.trunc(value) : fail('#VALUE!');
}

function getNumberFormat(decimals: number): string {
  return `#,##0${decimals >= 1 ? `.${'0'.repeat(Math.min(decimals, 127))}` : ''}`;
}

function getRank(index: number): number {
  return index < 0 ? fail('#VALUE!') : index + 1;
}

/** Index from which a text is searched, given as a number from 1. */
function getStart({ length }: string, start = 1): number {
  const index = Math.trunc(start) - 1;

  return index >= 0 && index <= length ? index : fail('#VALUE!');
}

function getTexts(values: readonly Value[]): string[] {
  const texts: string[] = [];

  for (const value of values) {
    if (isList(value)) {
      forEachValue(value, (item) => texts.push(toText(item)));
    } else {
      texts.push(toText(value));
    }
  }
  return texts;
}
