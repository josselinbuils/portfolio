import { type TextStyle } from '../../../../types/Text';
import { type FontHandle } from '../../../core/handles';
import { hasActualText } from '../../content/marks';
import { type PageContent } from '../../content/PageContent';
import { type PageText } from '../../content/readPageText';
import { type DocumentFonts } from '../../fonts/DocumentFonts';
import { type TypedGlyph } from '../layoutLine';
import { type Look } from '../readLine';

/** Between a font and the one that replaces it, for which it is left as it is. */
const MAX_WIDTH_DIFFERENCE = 0.03;
const MAX_STRETCH = 1.3;
const MIN_STRETCH = 0.7;
const UNKNOWN_LETTER = '\uFFFD';

/** Finds what draws the letters that are typed in a text of the file. */
export class LetterFinder {
  /** By font, the letters that the page already draws. */
  private readonly knownCodes = new Map<FontHandle, Map<string, number>>();

  private readonly stretches = new Map<string, number>();

  constructor(
    { pdfium }: PageContent,
    { objects }: PageText,
    private readonly fonts: DocumentFonts,
  ) {
    for (const [object, { codes, letters }] of objects) {
      // The file gives them another text than the one of their font
      if (hasActualText(pdfium, object)) {
        continue;
      }
      const font = pdfium.FPDFTextObj_GetFont(object);
      const known = this.knownCodes.get(font) ?? new Map<string, number>();

      letters.forEach((letter, index) => {
        if (Array.from(letter).length === 1 && letter !== UNKNOWN_LETTER) {
          known.set(letter, codes[index]);
        }
      });
      this.knownCodes.set(font, known);
    }
  }

  /** In the font of the text, or in the closest one that comes with the app. */
  async find(letter: string, look: Look): Promise<TypedGlyph> {
    const { font } = look;
    const code = this.findOwnCode(font, letter);

    if (code !== undefined) {
      return { code };
    }
    const fallback = await this.fonts.getFallbackFont(this.fonts.getInfo(font));

    return {
      code: this.fonts.getFallbackCode(fallback, letter),
      fallback: { font: fallback, stretch: this.getStretch(look, fallback) },
    };
  }

  findOwnCode(font: FontHandle, letter: string): number | undefined {
    return (
      this.knownCodes.get(font)?.get(letter) ??
      this.fonts.findCode(font, letter)
    );
  }

  /** In a font that comes with the app. */
  async findStyled(
    letter: string,
    { font: family, isBold, isItalic }: TextStyle,
  ): Promise<TypedGlyph> {
    if (family === 'original') {
      throw new TypeError('This style is the one of the file.');
    }
    const font = await this.fonts.getFallbackFont({ family, isBold, isItalic });

    return {
      code: this.fonts.getFallbackCode(font, letter),
      fallback: { font, stretch: 1 },
    };
  }

  /** So that the letters of a fallback font are as wide as the ones around. */
  private getStretch(
    { fallbackScale, font }: Look,
    fallback: FontHandle,
  ): number {
    const key = `${font} ${fallback}`;
    const knownStretch = this.stretches.get(key);

    if (knownStretch !== undefined) {
      return knownStretch;
    }
    let width = 0;
    let fallbackWidth = 0;

    for (const [letter, code] of this.knownCodes.get(font) ?? []) {
      const fallbackCode = this.fonts.findCode(fallback, letter);

      if (fallbackCode !== undefined) {
        width += this.fonts.getWidth(font, code);
        fallbackWidth +=
          this.fonts.getWidth(fallback, fallbackCode) * fallbackScale.x;
      }
    }
    const ratio = fallbackWidth > 0 ? width / fallbackWidth : 1;
    const stretch =
      Math.abs(ratio - 1) < MAX_WIDTH_DIFFERENCE
        ? 1
        : Math.min(MAX_STRETCH, Math.max(MIN_STRETCH, ratio));

    this.stretches.set(key, stretch);
    return stretch;
  }
}
