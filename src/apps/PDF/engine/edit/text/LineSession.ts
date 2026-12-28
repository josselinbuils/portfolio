import { type StepId } from '../../../types/Document';
import { type Box, type Point } from '../../../types/Geometry';
import {
  type TextEdit,
  type TextLine,
  type TextStyle,
} from '../../../types/Text';
import { toFramePoint, toPagePoint } from '../../../utils/frames';
import { getText } from '../../../utils/textPlaces';
import {
  getFrameBox,
  invert,
  type Matrix,
  multiply,
  transformPoint,
} from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { type Rectangle } from '../../document/annotations/readAnnotationBox';
import { createText } from '../content/createText';
import { isCut } from '../content/helpers/isCut';
import { type PageContent } from '../content/PageContent';
import { type PageText } from '../content/readPageText';
import { type SeparatedLines, separateLines } from '../content/separateLines';
import { type DocumentFonts, type FontInfo } from '../fonts/DocumentFonts';
import { alignLetters } from './alignLetters';
import { createPusher, type Pusher } from './createPusher';
import { checkLine } from './helpers/checkLine';
import { checkParagraph } from './helpers/checkParagraph';
import { type Paragraph } from './helpers/findParagraph';
import { followRowEnds, type RowEnd } from './helpers/followRowEnds';
import { getRuns, type Run } from './helpers/getRuns';
import { getUsualSpace } from './helpers/getUsualSpace';
import { isClear, withObjects } from './helpers/isClear';
import { isPastEdge } from './helpers/isPastEdge';
import { isVisible } from './helpers/isVisible';
import { joinRows, type OwnRow } from './helpers/joinRows';
import { LetterFinder } from './helpers/LetterFinder';
import { placeParagraph } from './helpers/placeParagraph';
import { ASCENT, DESCENT } from './helpers/readPlacedItems';
import { type Row } from './helpers/readRows';
import { TextLinks } from './helpers/TextLinks';
import { TextUnderlines } from './helpers/TextUnderlines';
import { type Follower, WordFollower } from './helpers/WordFollower';
import {
  getLook,
  getPieceWidth,
  getSpaceWidth,
  isBlank,
  layoutLine,
  type Piece,
  type TypedPiece,
} from './layoutLine';
import { isSpace, type Look, readLine, type Unit } from './readLine';
import { getTextColor, setTextColor } from './textColor';
import { type TextChanges, type TextSession } from './TextSession';
import { toLetters } from './toLetters';
import { type PieceRow, wrapPieces } from './wrapPieces';

type OwnLetter = { index: number; text: string; unit: Unit };

type State = {
  edit: TextEdit;
  isWrapped: boolean;
  letters: string[];
  links: Rectangle[];
  /** Those that the page draws. */
  objects: PageObjectHandle[];
  rowEnds: RowEnd[];
  /** How far what is under the paragraph went down. */
  shift: number;
  /** `font` is the one that was asked, even if the file has no bold for it. */
  style: TextStyle;
};

/** Of a space, compared to the size of the letters, when nothing else tells it. */
const DEFAULT_SPACE = 0.25;
/** In points. */
const MAX_SHIFT = 1e-3;

/**
 * A text of the file, whose letters that stay the same are not touched: a line,
 * or the whole paragraph that it belongs to. Places are the ones along and
 * across this line, from its corner.
 */
export class LineSession implements TextSession {
  /** What stays at its place when the size changes. */
  private readonly anchor: Point;

  /** For each line that the paragraph does not have in the file, whether something is already there, after each shift. */
  private readonly coveredRows = new Map<string, boolean>();

  private readonly createdObjects = new Map<string, PageObjectHandle>();

  private readonly finder: LetterFinder;

  private readonly follower: WordFollower;

  private readonly info: FontInfo;

  /** The spaces between the lines of the paragraph that the file does not draw. */
  private readonly lineSpaces = new Set<Unit>();

  private readonly links: TextLinks;

  /** With the index of the line that each one comes from. */
  private readonly lookRows: Map<Look, number>;

  private readonly looks: Look[];

  private readonly ownLetters: OwnLetter[];

  private readonly ownStyle: TextStyle;

  private readonly paragraph?: Paragraph;

  /** Created once the paragraph gets longer. `null` when what is under it has to stay. */
  private pusher?: null | Pusher;

  private readonly rowEnds: RowEnd[];

  private readonly rows: OwnRow[];

  private readonly separated: SeparatedLines;

  private readonly spaceWidth: number;

  private state: State;

  private readonly underlines: TextUnderlines;

  private readonly units: Unit[];

  constructor(
    private readonly content: PageContent,
    private readonly text: PageText,
    private readonly fonts: DocumentFonts,
    private readonly line: TextLine,
    private readonly stepId: StepId,
    ownParagraph?: Paragraph,
    isWrapped = true,
    canPush = true,
  ) {
    const lines = ownParagraph?.rows.map((row) => row.line) ?? [line];

    lines.forEach((item) => checkLine(content, text, item));
    this.separated = separateLines(content, text, lines);

    if (lines.length === 1 && !isVisible(content, this.separated, line)) {
      throw new Error('This text is not visible and cannot be changed.');
    }
    const units = lines.map((item) =>
      readLine(content, text, this.separated, fonts, item),
    );

    this.lookRows = new Map(
      units.flatMap((rowUnits, index) =>
        rowUnits.flatMap(({ glyphs }) =>
          glyphs.map(({ look }) => [look, index]),
        ),
      ),
    );
    this.looks = [...this.lookRows.keys()];
    lines.forEach((item, index) => {
      const { x } = toFramePoint(line, item);

      units[index].forEach((unit) => {
        unit.start += x;
      });
      this.looks
        .filter((look) => this.lookRows.get(look) === index)
        .forEach((look) => {
          look.start += x;
        });
    });
    this.finder = new LetterFinder(content, text, fonts);

    const mainLook = this.looks.reduce((main, look) =>
      look.glyphCount > main.glyphCount ? look : main,
    );
    const { fallbackScale, matrix, object, size } = mainLook;
    const [, , c, d] = multiply(matrix, content.page.matrix);

    this.info = fonts.getInfo(mainLook.font);
    this.spaceWidth =
      (lines.length > 1 && ownParagraph?.alignment === 'justify'
        ? getUsualSpace(units, this.getOwnSpaceWidth(mainLook))
        : getSpaceWidth(units.flat(), line.height)) ??
      this.getOwnSpaceWidth(mainLook) ??
      DEFAULT_SPACE * fallbackScale.x * mainLook.size * mainLook.scale;

    this.rows =
      lines.length > 1
        ? joinRows(
            units,
            this.spaceWidth,
            text.lines.map((item) => getText(item)).join('\n'),
          )
        : [{ units: units[0] }];
    this.units = this.rows.flatMap((row) => row.units);
    this.rows.slice(0, -1).forEach((row) => {
      const unit = row.units[row.units.length - 1];

      if (unit.glyphs.length === 0) {
        this.lineSpaces.add(unit);
      }
    });
    this.follower = new WordFollower(
      line,
      this.rows.map((row, index) => ({ line: lines[index], units: row.units })),
    );
    this.links = new TextLinks(content, this.follower);
    this.underlines = new TextUnderlines(
      content,
      this.separated.objects,
      this.follower,
    );

    this.paragraph = ownParagraph;
    this.pusher = canPush ? undefined : null;

    // A line alone rather goes on to the right than over what is under it
    if (lines.length === 1 && !this.getPusher()) {
      this.paragraph = undefined;
    }
    const { paragraph } = this;

    if (paragraph) {
      const { alignment, end, rows, start } = paragraph;
      const x = {
        center: (start + end) / 2,
        justify: start,
        left: start,
        right: end,
      };

      this.anchor = { x: x[alignment], y: rows[0].baseline };

      if (this.looks.some((look) => isCut(content.pdfium, look.object))) {
        throw new Error('This text is cut by the edges of an area.');
      }
      checkParagraph(content, lines, this.getOtherObjects());
    } else {
      this.anchor = toFramePoint(
        line,
        transformPoint(multiply(this.looks[0].matrix, content.page.matrix), {
          x: 0,
          y: 0,
        }),
      );
    }
    this.ownLetters = this.units.flatMap((unit) =>
      unit.letters.map((letter, index) => ({ index, text: letter, unit })),
    );
    this.rowEnds = this.rows.slice(0, -1).map(({ units: rowUnits }) => {
      const lastUnit = rowUnits[rowUnits.length - 1];
      return {
        isLost: false,
        offset:
          this.ownLetters.findLastIndex(({ unit }) => unit === lastUnit) + 1,
      };
    });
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
        isWrapped: paragraph && isWrapped,
        lines: paragraph
          ? this.createLines(
              this.layOut(
                this.units.map((unit) => ({ type: 'kept', unit })),
                this.ownStyle,
                isWrapped ? undefined : this.rowEnds,
              ),
              this.ownStyle,
            )
          : [line],
        style: this.ownStyle,
      },
      isWrapped,
      letters: this.ownLetters.map((letter) => letter.text),
      links: this.links.rectangles,
      objects: content.readObjects(),
      rowEnds: this.rowEnds,
      shift: 0,
      style: this.ownStyle,
    };
  }

  getEdit(): TextEdit {
    return this.state.edit;
  }

  async update({
    isWrapped = this.state.isWrapped,
    style,
    text,
  }: TextChanges): Promise<TextEdit> {
    const { content } = this;
    const letters = text === undefined ? this.state.letters : toLetters(text);
    const matches = alignLetters(
      this.ownLetters.map((letter) => letter.text),
      letters,
    );
    const rowEnds = followRowEnds(this.state.rowEnds, this.rowEnds, {
      matches,
      next: letters,
      previous: this.state.letters,
    });
    const wantedStyle = { ...this.state.style, ...style };
    const usedStyle = this.getUsedStyle(wantedStyle);
    const pieces = await this.createPieces(letters, matches, usedStyle);
    const rows = this.layOut(
      pieces,
      usedStyle,
      isWrapped ? undefined : rowEnds,
      await this.createHyphens(usedStyle),
    );

    if (content.readObjects().join() !== this.state.objects.join()) {
      throw new Error('This text changed in the meantime. Click on it again.');
    }
    const underlines = this.underlines.getObjects(
      this.follow(this.underlines.underlines, rows, usedStyle),
    );
    const newObjects = this.createObjects(rows, usedStyle);
    const objects = this.separated.objects.flatMap(
      (object) => newObjects.get(object) ?? underlines.get(object) ?? [object],
    );
    const lines = this.createLines(rows, usedStyle);
    const growth = this.getGrowth(rows.length, usedStyle);

    const pusher = growth > MAX_SHIFT ? this.getPusher() : this.pusher;
    const { state: previousState } = this;
    const state: State = {
      edit: {
        canBreak: false,
        fontName: this.info.name,
        isWrapped: this.paragraph && isWrapped,
        lines,
        style: usedStyle,
      },
      isWrapped,
      letters,
      links: this.links.getRectangles(
        this.follow(this.links.links, rows, usedStyle),
      ),
      objects,
      rowEnds,
      shift: pusher?.getShift(growth) ?? 0,
      style: wantedStyle,
    };

    content.change(objects, this.stepId, {
      redo: () => {
        this.state = state;
        this.links.write(state.links);
        pusher?.push(state.shift);
      },
      undo: () => {
        this.state = previousState;
        this.links.write(previousState.links);
        pusher?.push(previousState.shift);
      },
    });
    // It depends on what the page now looks like
    state.edit.notice = this.getNotice(lines, pieces, usedStyle, growth);
    return state.edit;
  }

  /** Gives their style to the hyphens of the paragraph. */
  private async createHyphens(style: TextStyle): Promise<OwnRow[]> {
    const { rows } = this;

    return this.isRestyled(style)
      ? Promise.all(
          rows.map(async ({ hyphen, units }) => ({
            hyphen: hyphen && {
              ...(await this.createTypedPiece(
                '-',
                getLook(hyphen) ?? this.looks[0],
                style,
              )),
              letter: '',
            },
            units,
          })),
        )
      : rows;
  }

  private createLine(
    { index: rowIndex, pieces, start: rowStart, starts }: PieceRow,
    { size }: TextStyle,
    isLast: boolean,
  ): TextLine {
    const { line, ownStyle } = this;
    const scale = size / ownStyle.size;
    const ownRow = this.getOwnRow(rowIndex);
    const ownLine = ownRow?.line ?? line;
    const top =
      toFramePoint(line, ownLine).y +
      this.getBaseline(rowIndex) -
      (ownRow?.baseline ?? 0);
    const letters = pieces.flatMap((piece, pieceIndex) => {
      const start = starts[pieceIndex] - rowStart;
      const texts = piece.type === 'kept' ? piece.unit.letters : [piece.letter];
      const next = starts.at(pieceIndex + 1);
      const end = isBlank(piece)
        ? next === undefined
          ? start + this.spaceWidth
          : next - rowStart
        : start + getPieceWidth(piece);
      const width = (end - start) / texts.length;

      return texts.map((text, index) => ({
        charIndex: pieceIndex + index,
        end: (start + (index + 1) * width) * scale,
        start: (start + index * width) * scale,
        text,
      }));
    });

    return {
      ...ownLine,
      ...toPagePoint(line, this.scalePlace({ x: rowStart, y: top }, scale)),
      height: ownLine.height * scale,
      letters,
      separator: isLast ? ownLine.separator : '',
      width: letters
        .filter(({ text }) => isLast || text !== ' ')
        .reduce((width, { end }) => Math.max(width, end), 0),
    };
  }

  private createLines(rows: PieceRow[], style: TextStyle): TextLine[] {
    return rows.map((row, index) =>
      this.createLine(row, style, index === rows.length - 1),
    );
  }

  /** That of the file if nothing changes in it. */
  private createObject(
    { fallback, glyphs, look }: Run,
    { color, size }: TextStyle,
    rowIndex: number,
  ): PageObjectHandle {
    const { content, createdObjects, ownStyle } = this;
    const [{ position: origin }] = glyphs;
    const isRecolored = color !== ownStyle.color;
    const shift =
      this.getBaseline(rowIndex) - this.getBaseline(this.lookRows.get(look)!);

    if (
      !fallback &&
      !isRecolored &&
      size === ownStyle.size &&
      glyphs.length === look.glyphCount &&
      glyphs.every(({ index }, order) => index === order) &&
      Math.abs(shift) < MAX_SHIFT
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
        this.getChange(size / ownStyle.size, shift),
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

  /** What replaces each object of the text. */
  private createObjects(
    rows: PieceRow[],
    style: TextStyle,
  ): Map<PageObjectHandle, PageObjectHandle[]> {
    const { content, lookRows, looks } = this;
    const objects = new Map<PageObjectHandle, PageObjectHandle[]>(
      looks.map(({ object }) => [object, []]),
    );

    // Nothing is left of a text made of spaces
    if (!rows.every(({ pieces }) => pieces.every(isBlank))) {
      rows.forEach(({ index, pieces, starts }) =>
        getRuns(pieces, starts).forEach((run) =>
          objects
            .get(run.look.object)
            ?.push(this.createObject(run, style, index)),
        ),
      );
    }
    this.rows.forEach((_, index) => {
      const ownObjects = looks
        .filter((look) => lookRows.get(look) === index)
        .map(({ object }) => object);

      content.setReplacedId(
        ownObjects,
        ownObjects.flatMap((object) => objects.get(object)!),
      );
    });
    return objects;
  }

  private async createPieces(
    letters: string[],
    matches: (number | undefined)[],
    style: TextStyle,
  ): Promise<Piece[]> {
    const { looks, ownLetters } = this;
    const isRestyled = this.isRestyled(style);
    const pieces: Piece[] = [];
    let [look] = looks;

    for (let index = 0; index < letters.length; index++) {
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
      // One at a time, as they mostly use the same fonts
      pieces.push({
        ...(await this.createTypedPiece(letters[index], look, style)),
        replacedUnit: own?.unit,
      });
    }
    return pieces;
  }

  private createSpace(look: Look): TypedPiece {
    const code = this.hasSpaceGlyphs()
      ? this.finder.findOwnCode(look.font, ' ')
      : undefined;

    return {
      glyph: code === undefined ? undefined : { code },
      letter: ' ',
      look,
      type: 'typed',
      width: this.spaceWidth,
    };
  }

  private async createTypedPiece(
    letter: string,
    look: Look,
    style: TextStyle,
  ): Promise<TypedPiece> {
    const { finder, fonts } = this;
    const isRestyled = this.isRestyled(style);

    if (letter === ' ' && !isRestyled) {
      return this.createSpace(look);
    }
    const glyph = await (isRestyled
      ? finder.findStyled(letter, style)
      : finder.find(letter, look));
    const { fallback } = glyph;
    const font = fallback?.font ?? look.font;
    const scale = fallback ? fallback.stretch * look.fallbackScale.x : 1;

    return {
      glyph,
      letter,
      look,
      type: 'typed',
      width: fonts.getWidth(font, glyph.code) * scale * look.size * look.scale,
    };
  }

  /** The new places of what goes with the words. */
  private follow(
    followers: Follower[],
    rows: PieceRow[],
    { size }: TextStyle,
  ): Box[][] {
    return this.follower.follow(followers, rows, ({ x, y }, ownRow, row) =>
      this.scalePlace(
        { x, y: y + this.getBaseline(row) - this.getBaseline(ownRow) },
        size / this.ownStyle.size,
      ),
    );
  }

  /** Across the lines, for the one that takes the place of a line of the file or that comes after them. */
  private getBaseline(rowIndex: number): number {
    const { paragraph } = this;

    return paragraph
      ? this.getOwnRow(rowIndex)!.baseline +
          Math.max(0, rowIndex - paragraph.rows.length + 1) * paragraph.spacing
      : 0;
  }

  /** What makes the text larger, once moved across the lines. */
  private getChange(scale: number, shift: number): Matrix {
    const { matrix } = this.content.page;
    const inverse = invert(matrix);
    const [from, to, anchor] = [
      { x: 0, y: 0 },
      { x: 0, y: shift },
      this.anchor,
    ].map((place) => transformPoint(inverse, toPagePoint(this.line, place)));

    return [
      scale,
      0,
      0,
      scale,
      anchor.x + (to.x - from.x - anchor.x) * scale,
      anchor.y + (to.y - from.y - anchor.y) * scale,
    ];
  }

  /** How much lower the paragraph ends than in the file. */
  private getGrowth(rowCount: number, { size }: TextStyle): number {
    const { ownStyle, paragraph } = this;

    if (!paragraph) {
      return 0;
    }
    const baseline = this.getBaseline(rowCount - 1);
    const { y } = this.scalePlace({ x: 0, y: baseline }, size / ownStyle.size);

    return (
      y -
      this.getBaseline(paragraph.rows.length - 1) +
      DESCENT * (size - ownStyle.size)
    );
  }

  /** Tells which letters had to be taken from another font. */
  private getNotice(
    lines: TextLine[],
    pieces: Piece[],
    { font }: TextStyle,
    growth: number,
  ): string | undefined {
    const letters = new Set(
      pieces.flatMap((piece) =>
        piece.type === 'typed' && piece.glyph?.fallback ? piece.letter : [],
      ),
    );

    if (letters.size > 0 && font === 'original') {
      return `The font of this text does not have ${[...letters].join(' ')}, drawn with a similar one.`;
    }
    const { page } = this.content;
    const ownLines = this.paragraph?.rows.map(({ line }) => line) ?? [
      this.line,
    ];

    if (isPastEdge(page, lines) && !isPastEdge(page, ownLines)) {
      return 'The text goes past the edge of the page.';
    }
    if (
      growth <= this.state.shift ||
      !(
        this.pusher?.isOver(growth) ||
        lines.some((_, index) => this.isCovered(index))
      )
    ) {
      return undefined;
    }
    return this.pusher
      ? 'There is no room left under the paragraph: its new lines go over what is there.'
      : 'The paragraph has more lines, which go over what is under it.';
  }

  /** Those that the page draws without the text and what goes with it. */
  private getOtherObjects(): PageObjectHandle[] {
    const ownObjects = new Set(
      [...this.looks, ...this.underlines.underlines].map(
        ({ object }) => object,
      ),
    );
    return this.separated.objects.filter((object) => !ownObjects.has(object));
  }

  private getOwnRow(rowIndex: number): Row | undefined {
    return this.paragraph?.rows.at(rowIndex) ?? this.paragraph?.rows.at(-1);
  }

  /** Nothing if the font has no space. */
  private getOwnSpaceWidth({ font, scale, size }: Look): number | undefined {
    const code = this.finder.findOwnCode(font, ' ');

    return code === undefined
      ? undefined
      : this.fonts.getWidth(font, code) * size * scale;
  }

  private getPusher(): null | Pusher {
    const { content, line, paragraph, text } = this;

    if (this.pusher === undefined) {
      const ownLines = new Set(paragraph?.rows.map((row) => row.line));

      this.pusher =
        (paragraph &&
          createPusher(
            content,
            {
              ...text,
              lines: text.lines.filter((other) => !ownLines.has(other)),
            },
            line,
            placeParagraph(line, paragraph),
            this.getOtherObjects(),
          )) ??
        null;
    }
    return this.pusher;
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

  /** Whether a line that the paragraph does not have in the file goes over something. */
  private isCovered(rowIndex: number): boolean {
    const { content, coveredRows, line, paragraph, state } = this;

    if (!paragraph || rowIndex < paragraph.rows.length) {
      return false;
    }
    const key = `${rowIndex} ${state.shift}`;
    let isCovered = coveredRows.get(key);

    if (isCovered === undefined) {
      const { end, rows, start } = paragraph;
      const { size } = rows[0];

      isCovered = !withObjects(content, this.getOtherObjects(), () =>
        isClear(
          content,
          getFrameBox({
            ...line,
            ...toPagePoint(line, {
              x: start,
              y: this.getBaseline(rowIndex) - ASCENT * size,
            }),
            height: (ASCENT + DESCENT) * size,
            width: end - start,
          }),
          2 * size,
        ),
      );
      coveredRows.set(key, isCovered);
    }
    return isCovered;
  }

  private isRestyled({ font, isBold, isItalic }: TextStyle): boolean {
    const { ownStyle } = this;

    return (
      font !== ownStyle.font ||
      isBold !== ownStyle.isBold ||
      isItalic !== ownStyle.isItalic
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

  /** Gives their places to the letters. */
  private layOut(
    pieces: Piece[],
    { size }: TextStyle,
    rowEnds: RowEnd[] | undefined,
    rows = this.rows,
  ): PieceRow[] {
    const { anchor, line, lineSpaces, paragraph, spaceWidth } = this;

    const layOutAlone = (): PieceRow[] => [
      {
        index: 0,
        pieces,
        start: 0,
        starts: layoutLine(this.units, pieces, line.height, spaceWidth),
      },
    ];

    if (!paragraph) {
      return layOutAlone();
    }
    const { alignment, end, hasMarker, start } = paragraph;
    const scale = size / this.ownStyle.size;

    const newRows = wrapPieces(pieces, {
      alignment,
      end: anchor.x + (end - anchor.x) / scale,
      hasMarker,
      isSameSize: scale === 1,
      rowEnds,
      rows,
      spaceWidth,
      start: anchor.x + (start - anchor.x) / scale,
    });

    // A line that still fits keeps its own gaps
    if (paragraph.rows.length === 1 && newRows.length === 1) {
      return layOutAlone();
    }
    return newRows.map((row) => ({
      ...row,
      // Those that are no longer at the end of a line
      pieces: row.pieces.map((piece, index) => {
        const previous = row.pieces.slice(0, index).at(-1);

        return piece.type === 'kept' &&
          lineSpaces.has(piece.unit) &&
          previous &&
          index < row.pieces.length - 1
          ? this.createSpace(getLook(previous) ?? this.looks[0])
          : piece;
      }),
    }));
  }

  private scalePlace({ x, y }: Point, scale: number): Point {
    const { anchor } = this;

    return {
      x: anchor.x + (x - anchor.x) * scale,
      y: anchor.y + (y - anchor.y) * scale,
    };
  }
}
