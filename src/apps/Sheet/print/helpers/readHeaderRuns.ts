import { applyTint, THEME_COLORS } from '../../file/helpers/colors';
import { type CellStyle } from '../../types/CellStyle';
import { type Theme } from '../../types/Theme';

/** What the codes stand for. */
export type HeaderFields = {
  date: string;
  fileName: string;
  page: number;
  pageCount: number;
  sheetName: string;
  time: string;
};

/** A text, or the picture of the part when there is none. */
export type HeaderRun = { style: HeaderStyle; text?: string };

export type HeaderStyle = Pick<
  CellStyle,
  | 'color'
  | 'fontFamily'
  | 'fontSize'
  | 'isBold'
  | 'isItalic'
  | 'isStruck'
  | 'isUnderlined'
> & {
  isDoublyUnderlined?: boolean;
  isSubscript?: boolean;
  isSuperscript?: boolean;
};

/** An ampersand that starts none of the codes is an ordinary one. */
const CODES =
  /&"(?<font>[^",]*),?(?<look>[^"]*)"|&K(?<rgb>[\da-fA-F]{6})|&K(?<themeColor>\d\d)(?<tint>[+-]\d{1,3})|&(?<size>\d{1,3})|&(?<number>[NP])(?<shift>[+-]\d+)?|&(?<letter>[ABDEFGHIOSTUXYZ&])|(?<text>[^&]+|&)/g;
const SWITCHES = {
  B: 'isBold',
  E: 'isDoublyUnderlined',
  I: 'isItalic',
  S: 'isStruck',
  U: 'isUnderlined',
  X: 'isSuperscript',
  Y: 'isSubscript',
} as const;

/** The files have these words in the language of the one who made them. */
const BOLD = /bold|fett|gras|negrit/i;
const ITALIC = /[ck]ursiv|corsivo|it[aá]li|obli/i;

/** Texts of a part of a header or footer, each one with its look. */
export function readHeaderRuns(
  source: string,
  fields: HeaderFields,
  defaultStyle: HeaderStyle,
  theme: Theme,
): HeaderRun[] {
  const { fonts } = theme;
  const texts: Record<string, string | undefined> = {
    '&': '&',
    A: fields.sheetName,
    D: fields.date,
    F: fields.fileName,
    T: fields.time,
  };
  const runs: HeaderRun[] = [];
  let style = defaultStyle;

  for (const { groups } of source.matchAll(CODES)) {
    const {
      font,
      letter = '',
      look,
      number,
      rgb,
      shift,
      size,
      text = '',
      themeColor,
      tint,
    } = groups as Record<string, string | undefined>;

    if (font !== undefined) {
      style = {
        ...style,
        fontFamily:
          { '': style.fontFamily, '+': fonts.major, '-': fonts.minor }[font] ??
          font,
        ...(look && { isBold: BOLD.test(look), isItalic: ITALIC.test(look) }),
      };
    } else if (letter in SWITCHES) {
      const name = SWITCHES[letter as keyof typeof SWITCHES];

      style = { ...style, [name]: !style[name] };
    } else if (rgb) {
      style = { ...style, color: `#${rgb}` };
    } else if (themeColor) {
      const color = theme.colors[THEME_COLORS[Number(themeColor)]] as
        string | undefined;

      style = {
        ...style,
        color: color && applyTint(color, Number(tint) / 100),
      };
    } else if (size) {
      style = { ...style, fontSize: Number(size) };
    } else if (letter === 'G') {
      runs.push({ style });
    } else {
      const value = number
        ? fields[number === 'N' ? 'pageCount' : 'page'] + Number(shift ?? 0)
        : (texts[letter] ?? text);

      runs.push({ style, text: String(value) });
    }
  }
  return runs;
}
