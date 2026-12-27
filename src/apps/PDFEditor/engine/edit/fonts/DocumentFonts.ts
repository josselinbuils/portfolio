import { createDocument } from '../../core/createDocument';
import { type Engine } from '../../core/Engine';
import { type FontHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { type PDFDocument } from '../../core/PDFDocument';
import { readTextCodes } from '../content/objectMemory';
import {
  type FallbackFont,
  getFallbackFontName,
  loadFallbackFont,
} from './loadFallbackFont';

export type FontInfo = FallbackFont & {
  /** One of those that come with the app, from a text added before. */
  isFallback: boolean;
  /** To show. */
  name: string;
};

const FLAG_FIXED_PITCH = 1 << 0;
const FLAG_FORCE_BOLD = 1 << 18;
const FLAG_ITALIC = 1 << 6;
const FLAG_SERIF = 1 << 1;

/** The weights that the files give are often wrong. */
const BOLD_NAME =
  /bold|black|heavy|demi|semibd|medi(?!um)|cmbx|[ ,-](?:bd|blk)|TB$/i;
const FALLBACK_NAME = /^Liberation(?:Mono|Sans|Serif)(?:-|$)/;
const ITALIC_NAME = /ital|obli|slant/i;
const MONO_NAME =
  /mono|cour|consol|menlo|typewriter|cmtt|(?:fira|source) ?code/i;
const SANS_NAME =
  /sans|arial|helvet|verdana|tahoma|calibri|segoe|roboto|inter|open|lato|gothic|cmss|frutiger|univers|futura|myriad/i;
const SERIF_NAME =
  /serif|times|roman|garamond|georgia|cambria|palatino|minion|bookman|century|caslon|baskerville|didot|cmr|cmbx|cmti|sfrm|nimbusrom/i;
const SUBSET_PREFIX = /^[A-Z]{6}\+/;
/** The files often write one for another. */
const HYPHENS = /[\u00ad\u2010\u2011]/g;

/** Of the letters whose drawings are compared to find the one of a missing letter. */
const FIRST_TESTED_LETTER = 0x21;
const LAST_TESTED_LETTER = 0x17f;
/** A letter that is not in a font can have the drawing of a missing one, that several letters share. */
const MAX_SAME_ASCII_DRAWINGS = 3;
const STANDARD_FONTS = [
  'Helvetica',
  'Helvetica-Bold',
  'Helvetica-Oblique',
  'Helvetica-BoldOblique',
];
const TRUETYPE = 2;
const UNITS = 1000;

const documentFonts = new WeakMap<PDFDocument, DocumentFonts>();

/** What the fonts of the document can write, and those that are added to it. */
export class DocumentFonts {
  private readonly codes = new Map<string, number | undefined>();

  private readonly drawingCounts = new Map<FontHandle, Map<string, number>>();

  private readonly fallbackFonts = new Map<string, FontHandle>();

  private readonly pdfium: Pdfium;

  private standardFonts?: FontHandle[];

  private readonly widths = new Map<string, number>();

  constructor(private readonly engine: Engine) {
    this.pdfium = engine.pdfium;
  }

  /** The code of a letter, if the font of the file can draw it. */
  findCode(font: FontHandle, letter: string): number | undefined {
    const key = `${font} ${letter}`;

    if (!this.codes.has(key)) {
      this.codes.set(key, this.searchCode(font, letter));
    }
    return this.codes.get(key);
  }

  /** Refuses a letter that the fonts of the app do not have. */
  getFallbackCode(font: FontHandle, letter: string): number {
    const code = this.findCode(font, letter);

    if (code === undefined) {
      throw new Error(`The fonts of the app do not have the letter ${letter}.`);
    }
    return code;
  }

  /** One of the fonts that come with the app. */
  async getFallbackFont(font: FallbackFont): Promise<FontHandle> {
    const { engine, fallbackFonts, pdfium } = this;
    const name = getFallbackFontName(font);
    const loadedFont = fallbackFonts.get(name);

    if (loadedFont) {
      return loadedFont;
    }
    const file = await loadFallbackFont(font);
    const handle = pdfium.withMemory((allocator) =>
      pdfium.FPDFText_LoadFont(
        engine.document.handle,
        allocator.bytes(file),
        file.length,
        TRUETYPE,
        1,
      ),
    );

    fallbackFonts.set(name, handle);
    return handle;
  }

  getInfo(font: FontHandle): FontInfo {
    const { pdfium } = this;
    const flags = pdfium.FPDFFont_GetFlags(font);
    const name = pdfium
      .readText('utf-8', (buffer, size) =>
        pdfium.FPDFFont_GetBaseFontName(font, buffer, size),
      )
      .replace(SUBSET_PREFIX, '');

    return {
      family: getFamily(name, flags),
      isBold: BOLD_NAME.test(name) || (flags & FLAG_FORCE_BOLD) !== 0,
      isFallback: FALLBACK_NAME.test(name),
      isItalic: ITALIC_NAME.test(name) || (flags & FLAG_ITALIC) !== 0,
      name: name.replaceAll(/[,-]+/g, ' '),
    };
  }

  /** What a code moves the next letter by, for a size of 1. */
  getWidth(font: FontHandle, code: number): number {
    const key = `${font} ${code}`;
    const width =
      this.widths.get(key) ??
      this.withText(font, (object) => {
        this.pdfium.withMemory((allocator) =>
          this.pdfium.FPDFText_SetCharcodes(
            object,
            allocator.ints([code, code]),
            2,
          ),
        );
        return readTextCodes(this.pdfium, object).positions[1] / UNITS;
      });

    this.widths.set(key, width);
    return width;
  }

  /** Not for the fonts whose letters are small drawings of the file. */
  hasOutlines(font: FontHandle): boolean {
    return (
      this.getDrawingCount(font, '') <= LAST_TESTED_LETTER - FIRST_TESTED_LETTER
    );
  }

  /** The outline of a letter, empty if the font does not draw it. */
  private getDrawing(font: FontHandle, letter: number): string {
    const { pdfium } = this;
    const path = pdfium.FPDFFont_GetGlyphPath(font, letter, UNITS);
    const count = path ? pdfium.FPDFGlyphPath_CountGlyphSegments(path) : 0;

    return pdfium.withMemory((allocator) => {
      const point = allocator.empty(8);

      return Array.from({ length: Math.max(count, 0) }, (_, index) => {
        pdfium.FPDFPathSegment_GetPoint(
          pdfium.FPDFGlyphPath_GetGlyphPathSegment(path, index),
          point,
          point + 4,
        );
        return pdfium
          .readFloats(point, 2)
          .map((value) => value.toFixed(3))
          .join(' ');
      }).join();
    });
  }

  private getDrawingCount(font: FontHandle, drawing: string): number {
    const counts = this.drawingCounts.get(font) ?? new Map<string, number>();

    if (!this.drawingCounts.has(font)) {
      for (
        let letter = FIRST_TESTED_LETTER;
        letter <= LAST_TESTED_LETTER;
        letter++
      ) {
        const tested = this.getDrawing(font, letter);
        counts.set(tested, (counts.get(tested) ?? 0) + 1);
      }
      this.drawingCounts.set(font, counts);
    }
    return counts.get(drawing) ?? 0;
  }

  /** PDFium draws the letters that a font of the file does not hold with a font of its own. */
  private isReplaced(
    font: FontHandle,
    letter: number,
    drawing: string,
  ): boolean {
    const { engine, pdfium } = this;

    if (pdfium.FPDFFont_GetIsEmbedded(font) !== 1) {
      return false;
    }
    this.standardFonts ??= STANDARD_FONTS.map((name) =>
      pdfium.withMemory((allocator) =>
        pdfium.FPDFText_LoadStandardFont(
          engine.document.handle,
          allocator.utf8(name),
        ),
      ),
    );
    return this.standardFonts.some(
      (standardFont) => this.getDrawing(standardFont, letter) === drawing,
    );
  }

  /** What the file says that a code is, as when its text is copied. */
  private readLetter(font: FontHandle, code: number): string {
    const { pdfium } = this;
    const { close, handle: document } = createDocument(pdfium);
    const page = pdfium.FPDFPage_New(document, 0, UNITS, UNITS);
    const object = pdfium.FPDFPageObj_CreateTextObj(document, font, 1);

    // Twice, since a space alone is not read
    pdfium.withMemory((allocator) =>
      pdfium.FPDFText_SetCharcodes(object, allocator.ints([code, code]), 2),
    );
    pdfium.FPDFPage_InsertObjectAtIndex(page, object, 0);
    const textPage = pdfium.FPDFText_LoadPage(page);
    const count = pdfium.FPDFText_CountChars(textPage);
    const letters = Array.from({ length: Math.ceil(count / 2) }, (_, index) =>
      pdfium.FPDFText_GetUnicode(textPage, index),
    );

    pdfium.FPDFText_ClosePage(textPage);
    pdfium.FPDF_ClosePage(page);
    close();
    return String.fromCharCode(...letters);
  }

  private searchCode(font: FontHandle, letter: string): number | undefined {
    const { pdfium } = this;
    const { codes } = this.withText(font, (object) => {
      const isWritten = pdfium.withMemory((allocator) =>
        pdfium.FPDFText_SetText(object, allocator.utf16(letter)),
      );
      return isWritten ? readTextCodes(pdfium, object) : { codes: [] };
    });

    // In a font that only holds some letters, PDFium can give the code of another one
    if (
      codes.length !== 1 ||
      this.getWidth(font, codes[0]) === 0 ||
      normalize(this.readLetter(font, codes[0])) !== normalize(letter)
    ) {
      return undefined;
    }
    if (letter.trim() === '') {
      return codes[0];
    }
    const character = letter.codePointAt(0) ?? 0;
    const drawing = this.getDrawing(font, character);
    const isMissing =
      drawing === '' ||
      this.getDrawingCount(font, drawing) >
        (character < 0x7f ? MAX_SAME_ASCII_DRAWINGS : 1) ||
      this.isReplaced(font, character, drawing);

    return isMissing ? undefined : codes[0];
  }

  private withText<Result>(
    font: FontHandle,
    callback: (
      object: ReturnType<Pdfium['FPDFPageObj_CreateTextObj']>,
    ) => Result,
  ): Result {
    const { engine, pdfium } = this;
    const object = pdfium.FPDFPageObj_CreateTextObj(
      engine.document.handle,
      font,
      UNITS,
    );

    try {
      return callback(object);
    } finally {
      pdfium.FPDFPageObj_Destroy(object);
    }
  }
}

export function getDocumentFonts(engine: Engine): DocumentFonts {
  const fonts = documentFonts.get(engine.document) ?? new DocumentFonts(engine);

  documentFonts.set(engine.document, fonts);
  return fonts;
}

function getFamily(name: string, flags: number): FallbackFont['family'] {
  if (MONO_NAME.test(name)) {
    return 'mono';
  }
  if (SANS_NAME.test(name)) {
    return 'sans';
  }
  if (SERIF_NAME.test(name)) {
    return 'serif';
  }
  // Often wrong, so only when the name says nothing
  if ((flags & FLAG_FIXED_PITCH) !== 0) {
    return 'mono';
  }
  return (flags & FLAG_SERIF) !== 0 ? 'serif' : 'sans';
}

/** The same text for the letters that look the same. */
function normalize(text: string): string {
  return text.normalize('NFKC').replaceAll(HYPHENS, '-');
}
