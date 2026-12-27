import { type TextFont } from '../../../types/Text';

export type FallbackFont = {
  family: Exclude<TextFont, 'original'>;
  isBold: boolean;
  isItalic: boolean;
};

const FAMILY_NAMES = { mono: 'Mono', sans: 'Sans', serif: 'Serif' };

const files = new Map<string, Uint8Array>();

export function getFallbackFontName({
  family,
  isBold,
  isItalic,
}: FallbackFont): string {
  const style = `${isBold ? 'Bold' : ''}${isItalic ? 'Italic' : ''}`;

  return `Liberation${FAMILY_NAMES[family]}-${style || 'Regular'}`;
}

/** The file of a font that comes with the app. */
export async function loadFallbackFont(
  font: FallbackFont,
): Promise<Uint8Array> {
  const name = getFallbackFontName(font);
  const file = files.get(name) ?? (await loadFile(name));

  files.set(name, file);
  return file;
}

async function loadFile(name: string): Promise<Uint8Array> {
  try {
    const response = await fetch(
      new URL(`./files/${name}.ttf`, import.meta.url),
    );

    if (response.ok) {
      return new Uint8Array(await response.arrayBuffer());
    }
  } catch {
    // Same message as for an answer that is an error
  }
  throw new Error('The font could not be loaded. Check the connection.');
}
