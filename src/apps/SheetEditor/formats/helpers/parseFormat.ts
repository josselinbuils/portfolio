import { INDEXED_COLORS } from '../INDEXED_COLORS';

export type FormatSection = {
  color?: string;
  condition?: { operand: number; operator: string };
  isDate: boolean;
  /** Language of the names of the months and of the days. */
  locale?: string;
  /** Replaces the section with the way the visitor writes them. */
  systemFormat?: 'date' | 'time';
  tokens: readonly FormatToken[];
};

export type FormatToken = {
  /** The letters of the dates are in lowercase. */
  text: string;
  type:
    | 'comma'
    | 'date'
    | 'digit'
    | 'elapsed'
    | 'exponent'
    | 'fraction'
    | 'general'
    | 'literal'
    | 'meridiem'
    | 'minute'
    | 'percent'
    | 'placeholder'
    | 'point'
    | 'slash'
    | 'text';
};

/** From [Color1] to [Color8], which can also be written with their number. */
const COLOR_NAMES = 'black white red green blue yellow magenta cyan'.split(' ');

/** By their number in the files, in hexadecimal. */
const LANGUAGES: Record<string, string | undefined> = {
  '40a': 'es-ES',
  '40b': 'fi-FI',
  '40c': 'fr-FR',
  '40d': 'he-IL',
  '40e': 'hu-HU',
  '41a': 'hr-HR',
  '41b': 'sk-SK',
  '41d': 'sv-SE',
  '41e': 'th-TH',
  '41f': 'tr-TR',
  '42a': 'vi-VN',
  '80a': 'es-MX',
  '80c': 'fr-BE',
  '100c': 'fr-CH',
  '401': 'ar-SA',
  '402': 'bg-BG',
  '403': 'ca-ES',
  '404': 'zh-TW',
  '405': 'cs-CZ',
  '406': 'da-DK',
  '407': 'de-DE',
  '408': 'el-GR',
  '409': 'en-US',
  '410': 'it-IT',
  '411': 'ja-JP',
  '412': 'ko-KR',
  '413': 'nl-NL',
  '414': 'nb-NO',
  '415': 'pl-PL',
  '416': 'pt-BR',
  '418': 'ro-RO',
  '419': 'ru-RU',
  '421': 'id-ID',
  '422': 'uk-UA',
  '424': 'sl-SI',
  '425': 'et-EE',
  '426': 'lv-LV',
  '427': 'lt-LT',
  '439': 'hi-IN',
  '804': 'zh-CN',
  '807': 'de-CH',
  '809': 'en-GB',
  '813': 'nl-BE',
  '816': 'pt-PT',
  '1009': 'en-CA',
  c0a: 'es-ES',
  c0c: 'fr-CA',
  c07: 'de-AT',
  c09: 'en-AU',
};

const MAX_FORMATS = 1000;

const TOKEN_REGEX =
  /"(?<quoted>[^"]*)"?|\\(?<escaped>.)|_(?<padding>.)|\*(?<fill>.)|\[(?<bracket>[^\]]*)\]|general|am\/pm|a\/p|e[+-]|y+|m+|d+|h+|s+|./gisu;

const TOKEN_TYPES: Record<string, FormatToken['type'] | undefined> = {
  '0': 'placeholder',
  '#': 'placeholder',
  '%': 'percent',
  ',': 'comma',
  '.': 'point',
  '/': 'slash',
  '?': 'placeholder',
  '@': 'text',
  'a/p': 'meridiem',
  'am/pm': 'meridiem',
  'e+': 'exponent',
  'e-': 'exponent',
  general: 'general',
};

const formats = new Map<string, readonly FormatSection[]>();

export function parseFormat(format: string): readonly FormatSection[] {
  let sections = formats.get(format);

  if (!sections) {
    sections = splitSections(format).map(createSection);

    if (formats.size >= MAX_FORMATS) {
      formats.clear();
    }
    formats.set(format, sections);
  }
  return sections;
}

/** Finds the minutes among the months, and the fractions of seconds. */
function createDateTokens(tokens: readonly FormatToken[]): FormatToken[] {
  const dateTokens: FormatToken[] = [];
  let unit = '';

  tokens.forEach((token, index) => {
    const lastToken = dateTokens.at(-1);

    if (isUnit(token)) {
      const isMinute =
        /^mm?$/.test(token.text) &&
        token.type === 'date' &&
        (/^[hs]/.test(unit) ||
          tokens
            .slice(index + 1)
            .find(isUnit)
            ?.text.startsWith('s'));

      dateTokens.push(isMinute ? { ...token, type: 'minute' } : token);
      unit = token.text;
    } else if (token.type === 'meridiem') {
      dateTokens.push(token);
    } else if (token.text === '0' && lastToken?.type === 'fraction') {
      lastToken.text += '0';
    } else if (
      token.type === 'point' &&
      unit.startsWith('s') &&
      tokens[index + 1]?.text === '0'
    ) {
      dateTokens.push({ text: '', type: 'fraction' });
    } else {
      dateTokens.push({ text: token.text, type: 'literal' });
    }
  });
  return dateTokens;
}

function createSection(matches: readonly RegExpExecArray[]): FormatSection {
  const section: Omit<FormatSection, 'tokens'> = { isDate: false };
  const tokens: FormatToken[] = [];

  for (const { 0: text, groups = {} } of matches) {
    const { bracket, escaped, fill, padding, quoted } = groups as Record<
      string,
      string | undefined
    >;
    const literal = quoted ?? escaped;

    if (literal !== undefined) {
      tokens.push({ text: literal, type: 'literal' });
    } else if (padding !== undefined || fill !== undefined) {
      // Stands for the room of a character, or repeats one up to the width of the cell
      if (padding !== undefined || fill === ' ') {
        tokens.push({ text: ' ', type: 'literal' });
      }
    } else if (bracket !== undefined) {
      const token = readBracket(bracket.toLowerCase(), bracket, section);

      if (token) {
        tokens.push(token);
      }
    } else {
      tokens.push(createToken(text));
    }
  }
  const isDate = tokens.some(isUnit);

  return {
    ...section,
    isDate,
    tokens: isDate ? createDateTokens(tokens) : tokens,
  };
}

function createToken(text: string): FormatToken {
  const lowerText = text.toLowerCase();

  if (/^[dhmsy]/.test(lowerText)) {
    return { text: lowerText, type: 'date' };
  }
  const type = TOKEN_TYPES[lowerText];

  return { text, type: type ?? (/\d/.test(text) ? 'digit' : 'literal') };
}

function isUnit({ type }: FormatToken): boolean {
  return type === 'date' || type === 'elapsed';
}

/** Completes the section, or gives a token to show there. */
function readBracket(
  content: string,
  originalContent: string,
  section: Omit<FormatSection, 'tokens'>,
): FormatToken | undefined {
  if (/^(?:h+|m+|s+)$/.test(content)) {
    return { text: content, type: 'elapsed' };
  }
  const color =
    COLOR_NAMES.indexOf(content) + 1 ||
    Number(/^color\s*(\d+)$/.exec(content)?.[1]);

  if (color) {
    const code = INDEXED_COLORS.at(color - 1);

    section.color = code && `#${code}`;
    return undefined;
  }
  const condition = /^(<[=>]?|>=?|=)\s*(-?[\d.]+(?:e[+-]?\d+)?)$/.exec(content);

  if (condition) {
    section.condition = {
      operand: Number(condition[2]),
      operator: condition[1],
    };
    return undefined;
  }
  const currency = /^\$([^-]*)(?:-([\w-]+))?/.exec(originalContent);

  if (!currency) {
    return undefined;
  }
  const [, symbol, language = ''] = currency;
  const languageCode = /^[\da-f]{3,8}$/i.test(language)
    ? (Number.parseInt(language, 16) & 0xffff).toString(16)
    : language;

  if (/^(?:f800|x-sysdate)$/.test(languageCode)) {
    section.systemFormat = 'date';
  } else if (/^(?:f400|x-systime)$/.test(languageCode)) {
    section.systemFormat = 'time';
  } else {
    section.locale =
      LANGUAGES[languageCode] ??
      (/^[a-z]{2,3}(?:-|$)/i.test(languageCode) ? languageCode : undefined);
  }
  return symbol ? { text: symbol, type: 'literal' } : undefined;
}

function splitSections(format: string): RegExpExecArray[][] {
  const sections: RegExpExecArray[][] = [[]];

  for (const match of format.matchAll(TOKEN_REGEX)) {
    if (match[0] === ';') {
      sections.push([]);
    } else {
      sections.at(-1)?.push(match);
    }
  }
  return sections;
}
