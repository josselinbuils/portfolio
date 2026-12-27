import { changeLightness, mixColors } from '../../file/helpers/colors';
import { type Theme } from '../../types/Theme';

const ACCENTS = [
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
];
const DEFAULT_STYLE = 2;
const GREY = '#7f7f7f';
/** Of the accents once they have all been used: a factor of the lightness, then what is added. */
const VARIATIONS = [
  [1, 0],
  [0.6, 0],
  [0.8, 0.2],
  [0.8, 0],
  [0.6, 0.4],
  [0.5, 0],
];

/** Automatic colors of the series: greys, all the accents of the theme or the shades of one. */
export function createPalette(
  { colors }: Theme,
  style = DEFAULT_STYLE,
  count: number,
): (index: number) => string {
  const kind = (style - 1) % 8;

  if (kind === 1) {
    return (index) => {
      const [factor, addition] =
        VARIATIONS[Math.floor(index / ACCENTS.length) % VARIATIONS.length];

      return changeLightness(
        colors[ACCENTS[index % ACCENTS.length]] ?? GREY,
        (lightness) => lightness * factor + addition,
      );
    };
  }
  const color = colors[ACCENTS[kind - 2]] ?? GREY;

  return (index) => {
    const position = (index + 1) / (count + 1);

    return position < 0.5
      ? mixColors(color, '#000000', 0.5 + position)
      : mixColors(color, '#ffffff', Math.max(1.5 - position, 0.2));
  };
}
