import { type Theme } from '../../types/Theme';
import { readThemeColors, THEME_COLORS } from './colors';
import { findAll, findChild, parseXml } from './xml';

const DEFAULT_FONTS = { major: 'Calibri Light', minor: 'Calibri' };

export function readTheme(source?: string): Theme {
  const root = source ? parseXml(source) : undefined;
  const readFont = (kind: keyof Theme['fonts']): string => {
    const font = root && findAll(root, `${kind}Font`).at(0);

    return (
      findChild(font, 'latin')?.attributes.get('typeface') ||
      DEFAULT_FONTS[kind]
    );
  };
  const colors = readThemeColors(source);

  return {
    colors: Object.fromEntries(
      THEME_COLORS.flatMap((name, index) => {
        const color = colors[index]?.toLowerCase() ?? '';

        return /^[\da-f]{6}$/.test(color) ? [[name, `#${color}`]] : [];
      }),
    ),
    fonts: { major: readFont('major'), minor: readFont('minor') },
  };
}
