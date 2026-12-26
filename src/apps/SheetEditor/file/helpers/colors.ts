import { INDEXED_COLORS } from '../../formats/INDEXED_COLORS';
import { findAll, findChild, parseXml, type XmlNode } from './xml';

/** Gives nothing for the automatic colors. */
export type ColorReader = (
  node: Pick<XmlNode, 'attributes'> | undefined,
) => string | undefined;

/** Order of the indexes used by the files, unlike the one of the theme itself. */
const THEME_COLORS = [
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
];

const DEFAULT_THEME = [
  'ffffff',
  '000000',
  'e7e6e6',
  '44546a',
  '4472c4',
  'ed7d31',
  'a5a5a5',
  'ffc000',
  '5b9bd5',
  '70ad47',
  '0563c1',
  '954f72',
];

export function createColorReader(
  styles: undefined | XmlNode,
  theme: string | undefined,
): ColorReader {
  const themeColors = theme ? readThemeColors(theme) : DEFAULT_THEME;
  // The first ones are there twice
  const palette = [...INDEXED_COLORS.slice(0, 8), ...INDEXED_COLORS];

  if (styles) {
    findAll(findChild(styles, 'colors') ?? styles, 'rgbColor').forEach(
      (color, index) => {
        palette[index] = color.attributes.get('rgb')?.slice(-6) ?? '000000';
      },
    );
  }

  return (node) => {
    const rgb = node?.attributes.get('rgb');
    const themeIndex = node?.attributes.get('theme');
    const index = node?.attributes.get('indexed');
    const color =
      rgb?.slice(-6) ??
      (themeIndex ? themeColors[Number(themeIndex)] : undefined) ??
      (index ? palette[Number(index)] : undefined);

    return color && /^[\da-f]{6}$/i.test(color)
      ? applyTint(
          `#${color.toLowerCase()}`,
          Number(node?.attributes.get('tint') ?? 0),
        )
      : undefined;
  };
}

/** Share of the first color from 0 to 1. */
export function mixColors(color: string, other: string, share: number): string {
  const channels = getChannels(color);

  return toColor(
    getChannels(other).map(
      (channel, index) => channel + (channels[index] - channel) * share,
    ),
  );
}

/** Changes the lightness, from -1 for black to 1 for white. */
function applyTint(color: string, tint: number): string {
  if (tint === 0) {
    return color;
  }
  const channels = getChannels(color).map((channel) => channel / 255);
  const max = Math.max(...channels);
  const min = Math.min(...channels);
  const lightness = (max + min) / 2;
  const chroma = max - min;
  const range = 1 - Math.abs(2 * lightness - 1);
  const saturation = range === 0 ? 0 : chroma / range;
  const newLightness =
    tint < 0 ? lightness * (1 + tint) : lightness * (1 - tint) + tint;
  const newChroma = (1 - Math.abs(2 * newLightness - 1)) * saturation;

  return toColor(
    channels.map(
      (channel) =>
        255 *
        (newLightness +
          (chroma === 0 ? 0 : ((channel - lightness) / chroma) * newChroma)),
    ),
  );
}

function getChannels(color: string): number[] {
  return [1, 3, 5].map((start) =>
    Number.parseInt(color.slice(start, start + 2), 16),
  );
}

function readThemeColors(theme: string): (string | undefined)[] {
  const scheme = findAll(parseXml(theme), 'clrScheme').at(0);

  return THEME_COLORS.map((name) => {
    const color = findChild(scheme, name)?.children.at(0);

    return color?.attributes.get('lastClr') ?? color?.attributes.get('val');
  });
}

function toColor(channels: number[]): string {
  return `#${channels
    .map((channel) =>
      Math.min(255, Math.max(0, Math.round(channel)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
