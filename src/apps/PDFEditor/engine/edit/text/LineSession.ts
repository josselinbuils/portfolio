import { type StepId } from '../../../types/Document';
import {
  type TextEdit,
  type TextLine,
  type TextStyle,
} from '../../../types/Text';
import { type Matrix, multiply, transformPoint } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { createText } from '../content/createText';
import { type PageContent } from '../content/PageContent';
import { type PageText } from '../content/readPageText';
import { type SeparatedLines, separateLines } from '../content/separateLines';
import { type DocumentFonts, type FontInfo } from '../fonts/DocumentFonts';
import { alignLetters } from './alignLetters';
import { checkLine } from './helpers/checkLine';
import { getRuns, type Run } from './helpers/getRuns';
import { isPastEdge } from './helpers/isPastEdge';
import { isVisible } from './helpers/isVisible';
import { LetterFinder } from './helpers/LetterFinder';
import { getSpaceWidth, isBlank, layoutLine, type Piece } from './layoutLine';
import { isSpace, type Look, readLine, type Unit } from './readLine';
import { getTextColor, setTextColor } from './textColor';
import { type TextChanges, type TextSession } from './TextSession';
import { toLetters } from './toLetters';

type OwnLetter = { index: number; text: string; unit: Unit };

type State = {
  edit: TextEdit;
  /** Those that the page draws. */
  objects: PageObjectHandle[];
  /** `font` is the one that was asked, even if the file has no bold for it. */
  style: TextStyle;
};

/** Of a space, compared to the size of the letters, when nothing else tells it. */
const DEFAULT_SPACE = 0.25;
/** In the space of the text, compared to the size of the letters. */
const MAX_SHIFT = 1e-3;

/** A text of the file, whose letters that stay the same are not touched. */
export class LineSession implements TextSession {
  /** What stays at its place when the size changes, in the space of the page. */
  private readonly anchor;

  private readonly createdObjects = new Map<string, PageObjectHandle>();

  private readonly finder: LetterFinder;

  private readonly info: FontInfo;

  private readonly looks: Look[];

  private readonly ownLetters: OwnLetter[];

  private readonly ownStyle: TextStyle;

  private readonly separated: SeparatedLines;

  private readonly spaceWidth: number;

  private state: State;

  private readonly units: Unit[];

  constructor(
    private readonly content: PageContent,
    text: PageText,
    private readonly fonts: DocumentFonts,
    private readonly line: TextLine,
    private readonly stepId: StepId,
  ) {
    checkLine(content, text, line);

    this.separated = separateLines(content, text, [line]);

    if (!isVisible(content, this.separated, line)) {
      throw new Error('This text is not visible and cannot be changed.');
    }
    this.units = readLine(content, text, this.separated, fonts, line);
    this.looks = [
      ...new Set(
        this.units.flatMap(({ glyphs }) => glyphs.map(({ look }) => look)),
      ),
    ];
    this.finder = new LetterFinder(content, text, fonts);
    this.ownLetters = this.units.flatMap((unit) =>
      unit.letters.map((letter, index) => ({ index, text: letter, unit })),
    );

    const mainLook = this.looks.reduce((main, look) =>
      look.glyphCount > main.glyphCount ? look : main,
    );
    const { fallbackScale, matrix, object, size } = mainLook;
    const [, , c, d] = multiply(matrix, content.page.matrix);

    this.anchor = transformPoint(this.looks[0].matrix, { x: 0, y: 0 });
    this.info = fonts.getInfo(mainLook.font);
    this.spaceWidth =
      getSpaceWidth(this.units, line.height) ??
      this.getFontSpaceWidth(mainLook);
    this.ownStyle = {
      color: getTextColor(content.pdfium, object),
      font: this.info.isFallback ? this.info.family : 'original',
      isBold: this.info.isBold,
      isItalic: this.info.isItalic,
      size: Math.hypot(c, d) * size * fallbackScale.x,
    };
    this.state = {
      edit: {
        canBreak: false,
        fontName: this.info.name,
        lines: [line],
        style: this.ownStyle,
      },
      objects: content.readObjects(),
      style: this.ownStyle,
    };
  }

  getEdit(): TextEdit {
    return this.state.edit;
  }

  async update({ style, text }: TextChanges): Promise<TextEdit> {
    const { content } = this;
    const letters =
      text === undefined
        ? this.state.edit.lines[0].letters.map((letter) => letter.text)
        : toLetters(text);
    const wantedStyle = { ...this.state.style, ...style };
    const usedStyle = this.getUsedStyle(wantedStyle);
    const pieces = await this.createPieces(letters, usedStyle);

    if (content.readObjects().join() !== this.state.objects.join()) {
      throw new Error('This text changed in the meantime. Click on it again.');
    }
    const starts = layoutLine(
      this.units,
      pieces,
      this.line.height,
      this.spaceWidth,
    );
    const lineObjects = this.createObjects(pieces, starts, usedStyle);
    const objects = this.separated.objects.flatMap(
      (object) => lineObjects.get(object) ?? [object],
    );
    const line = this.createLine(pieces, starts, usedStyle);
    const state = {
      edit: {
        canBreak: false,
        fontName: this.info.name,
        lines: [line],
        notice: this.getNotice(line, pieces, usedStyle),
        style: usedStyle,
      },
      objects,
      style: wantedStyle,
    };
    const { state: previousState } = this;

    content.change(objects, this.stepId, {
      redo: () => {
        this.state = state;
      },
      undo: () => {
        this.state = previousState;
      },
    });
    return state.edit;
  }

  private createLine(
    pieces: Piece[],
    starts: number[],
    { size }: TextStyle,
  ): TextLine {
    const { anchor, content, line, ownStyle } = this;
    const scale = size / ownStyle.size;
    const shownAnchor = transformPoint(content.page.matrix, anchor);
    const letters = pieces.flatMap((piece, pieceIndex) => {
      const start = starts[pieceIndex];
      const texts = piece.type === 'kept' ? piece.unit.letters : [piece.letter];
      const end = isBlank(piece)
        ? (starts.at(pieceIndex + 1) ?? start + this.spaceWidth)
        : start + (piece.type === 'kept' ? piece.unit.width : piece.width);
      const width = (end - start) / texts.length;

      return texts.map((text, index) => ({
        charIndex: pieceIndex + index,
        end: (start + (index + 1) * width) * scale,
        start: (start + index * width) * scale,
        text,
      }));
    });

    return {
      ...line,
      height: line.height * scale,
      letters,
      width: letters.reduce((width, { end }) => Math.max(width, end), 0),
      x: shownAnchor.x + (line.x - shownAnchor.x) * scale,
      y: shownAnchor.y + (line.y - shownAnchor.y) * scale,
    };
  }

  /** That of the file if nothing changes in it. */
  private createObject(
    { fallback, glyphs, look }: Run,
    { color, size }: TextStyle,
  ): PageObjectHandle {
    const { content, createdObjects, ownStyle } = this;
    const [{ position: origin }] = glyphs;
    const isRecolored = color !== ownStyle.color;

    if (
      !fallback &&
      !isRecolored &&
      size === ownStyle.size &&
      glyphs.length === look.glyphCount &&
      glyphs.every(({ index }, order) => index === order) &&
      Math.abs(origin) < MAX_SHIFT * look.size
    ) {
      return look.object;
    }
    const font = fallback?.font;
    const scaleX = fallback ? fallback.stretch * look.fallbackScale.x : 1;
    const scaleY = fallback ? look.fallbackScale.y : 1;
    const newText = {
      codes: glyphs.map(({ code }) => code),
      font,
      look: look.object,
      matrix: multiply(
        multiply([scaleX, 0, 0, scaleY, origin, 0], look.matrix),
        this.getScaling(size / ownStyle.size),
      ),
      positions: glyphs.map(({ position }) => (position - origin) / scaleX),
      size: look.size,
    };
    const key = JSON.stringify([newText, color]);
    let object = createdObjects.get(key);

    if (!object) {
      object = createText(content, newText);

      if (isRecolored) {
        setTextColor(content.pdfium, object, color);
      }
      createdObjects.set(key, object);
    }
    return object;
  }

  /** What replaces each object of the line. */
  private createObjects(
    pieces: Piece[],
    starts: number[],
    style: TextStyle,
  ): Map<PageObjectHandle, PageObjectHandle[]> {
    const objects = new Map<PageObjectHandle, PageObjectHandle[]>(
      this.looks.map(({ object }) => [object, []]),
    );

    // Nothing is left of a text made of spaces
    if (!pieces.every(isBlank)) {
      getRuns(pieces, starts).forEach((run) =>
        objects.get(run.look.object)?.push(this.createObject(run, style)),
      );
    }
    this.content.setReplacedId(
      this.looks.map(({ object }) => object),
      [...objects.values()].flat(),
    );
    return objects;
  }

  private async createPieces(
    letters: string[],
    style: TextStyle,
  ): Promise<Piece[]> {
    const { finder, looks, ownLetters, ownStyle } = this;
    const isRestyled =
      style.font !== ownStyle.font ||
      style.isBold !== ownStyle.isBold ||
      style.isItalic !== ownStyle.isItalic;
    const matches = alignLetters(
      ownLetters.map(({ text }) => text),
      letters,
    );
    const pieces: Piece[] = [];
    let [look] = looks;

    for (let index = 0; index < letters.length; index++) {
      const letter = letters[index];
      const match = matches[index];
      const own = match === undefined ? undefined : ownLetters[match];

      if (own && !isRestyled && this.isWhole(own, matches, index)) {
        pieces.push({ type: 'kept', unit: own.unit });
        look = own.unit.glyphs.at(0)?.look ?? look;
        index += own.unit.letters.length - 1;
        continue;
      }
      look =
        own?.unit.glyphs.at(0)?.look ??
        this.getReplacedLook(matches, index) ??
        look;

      if (letter === ' ' && !isRestyled) {
        const code = this.hasSpaceGlyphs()
          ? finder.findOwnCode(look.font, letter)
          : undefined;

        pieces.push({
          glyph: code === undefined ? undefined : { code },
          letter,
          look,
          type: 'typed',
          width: this.spaceWidth,
        });
        continue;
      }
      // One at a time, as they mostly use the same fonts
      const glyph = await (isRestyled
        ? finder.findStyled(letter, style)
        : finder.find(letter, look));
      const { fallback } = glyph;
      const font = fallback?.font ?? look.font;
      const scale = fallback ? fallback.stretch * look.fallbackScale.x : 1;

      pieces.push({
        glyph,
        letter,
        look,
        type: 'typed',
        width:
          this.fonts.getWidth(font, glyph.code) *
          scale *
          look.size *
          look.scale,
      });
    }
    return pieces;
  }

  private getFontSpaceWidth({
    fallbackScale,
    font,
    scale,
    size,
  }: Look): number {
    const code = this.finder.findOwnCode(font, ' ');

    return (
      (code === undefined
        ? DEFAULT_SPACE * fallbackScale.x
        : this.fonts.getWidth(font, code)) *
      size *
      scale
    );
  }

  /** Tells which letters had to be taken from another font. */
  private getNotice(
    line: TextLine,
    pieces: Piece[],
    { font }: TextStyle,
  ): string | undefined {
    const letters = new Set(
      pieces.flatMap((piece) =>
        piece.type === 'typed' && piece.glyph?.fallback ? piece.letter : [],
      ),
    );

    const { page } = this.content;

    if (letters.size === 0 || font !== 'original') {
      return isPastEdge(page, [line]) && !isPastEdge(page, [this.line])
        ? 'The text goes past the edge of the page.'
        : undefined;
    }
    return `The font of this text does not have ${[...letters].join(' ')}, drawn with a similar one.`;
  }

  /** The look of what was where a letter is typed. */
  private getReplacedLook(
    matches: (number | undefined)[],
    index: number,
  ): Look | undefined {
    const previous = matches
      .slice(0, index)
      .findLast((own) => own !== undefined);
    const next = matches.slice(index).find((own) => own !== undefined);

    return this.ownLetters
      .slice(previous === undefined ? 0 : previous + 1, next)
      .flatMap(({ unit }) => unit.glyphs)
      .at(0)?.look;
  }

  private getScaling(scale: number): Matrix {
    const { x, y } = this.anchor;

    return [scale, 0, 0, scale, x * (1 - scale), y * (1 - scale)];
  }

  /** The font of the file has a single style. */
  private getUsedStyle(style: TextStyle): TextStyle {
    const { info, ownStyle } = this;

    if (style.font !== 'original') {
      return style;
    }
    return style.isBold === ownStyle.isBold &&
      style.isItalic === ownStyle.isItalic
      ? { ...style, font: ownStyle.font }
      : { ...style, font: info.family };
  }

  /** Whether the spaces of the line are letters, and not only gaps. */
  private hasSpaceGlyphs(): boolean {
    const spaces = this.units.filter(isSpace);

    return (
      spaces.length === 0 || spaces.some(({ glyphs }) => glyphs.length > 0)
    );
  }

  /** Whether all the letters that a glyph draws are kept, such as those of fi. */
  private isWhole(
    { index, unit }: OwnLetter,
    matches: (number | undefined)[],
    nextIndex: number,
  ): boolean {
    const match = matches[nextIndex]!;

    return (
      index === 0 &&
      unit.letters.every(
        (_, order) => matches[nextIndex + order] === match + order,
      )
    );
  }
}
