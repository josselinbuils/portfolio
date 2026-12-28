import { type StepId } from '../../../types/Document';
import { type Point } from '../../../types/Geometry';
import {
  type TextEdit,
  type TextLine,
  type TextStyle,
} from '../../../types/Text';
import { invert, type Matrix, multiply, toFrame } from '../../core/geometry';
import { type FontHandle, type PageObjectHandle } from '../../core/handles';
import { createText } from '../content/createText';
import { type PageContent, readMatrix } from '../content/PageContent';
import {
  type PageText,
  readFontSize,
  readPageText,
} from '../content/readPageText';
import {
  markBlockRow,
  readBlockRow,
  readBlockRows,
} from '../content/textBlocks';
import { type DocumentFonts } from '../fonts/DocumentFonts';
import {
  type FallbackFont,
  getFallbackFontName,
} from '../fonts/loadFallbackFont';
import { createPusher, type Pusher } from './createPusher';
import { isPastEdge } from './helpers/isPastEdge';
import { ASCENT, DESCENT } from './helpers/readPlacedItems';
import { getTextColor, setTextColor } from './textColor';
import { type TextChanges, type TextSession } from './TextSession';
import { toLetters } from './toLetters';

type Block = {
  /** From the space of the text, whose origin is its top left corner, to the one of the page. */
  matrix: Matrix;
  number: number;
  /** The letters of each row. */
  rows: string[][];
  style: TextStyle;
};

type Layout = {
  font: FontHandle;
  rows: {
    codes: number[];
    letters: string[];
    /** With the end of the row. */
    positions: number[];
  }[];
  /** In the space of the text. */
  size: number;
};

type State = {
  block: Block;
  edit: TextEdit;
  /** Those that the page draws. */
  objects: PageObjectHandle[];
  /** How far what is under the text went down. */
  shift: number;
};

/** Of the fonts that come with the app, for a size of 1. */
export const HEIGHTS = {
  mono: { ascent: 0.833, descent: 0.3 },
  sans: { ascent: 0.905, descent: 0.212 },
  serif: { ascent: 0.891, descent: 0.216 },
};
const ROW_HEIGHT = 1.2;

/** A text added by the app, with the fonts that come with it: it is written again as a whole. */
export class BlockSession implements TextSession {
  /** Place in the page, in front of everything for a new text. */
  private readonly index: number;

  private readonly otherObjects: PageObjectHandle[];

  /** Created once the text has more rows. `null` when what is under it has to stay. */
  private pusher?: null | Pusher;

  /** When the typing starts. */
  private readonly rowCount: number;

  private constructor(
    private readonly content: PageContent,
    private readonly fonts: DocumentFonts,
    private readonly stepId: StepId,
    private state: State,
    canPush = true,
  ) {
    this.pusher = canPush ? undefined : null;
    this.rowCount = state.block.rows.length;
    const objects = content.readObjects();
    const index = objects.findIndex((object) => state.objects.includes(object));

    this.index = index === -1 ? objects.length : index;
    this.otherObjects = objects.filter(
      (object) => !state.objects.includes(object),
    );
  }

  static async create(
    content: PageContent,
    fonts: DocumentFonts,
    point: Point,
    style: TextStyle,
    stepId: StepId,
    canPush?: boolean,
  ): Promise<BlockSession> {
    const numbers = [...readBlockRows(content).values()].map(
      ({ block }) => block,
    );
    const block: Block = {
      matrix: multiply(
        [1, 0, 0, -1, point.x, point.y],
        invert(content.page.matrix),
      ),
      number: Math.max(0, ...numbers) + 1,
      rows: [[]],
      style: { ...style, font: getFamily(style) },
    };

    return new BlockSession(
      content,
      fonts,
      stepId,
      {
        block,
        edit: createEdit(content, block, await layOut(content, fonts, block)),
        objects: [],
        shift: 0,
      },
      canPush,
    );
  }

  /** Nothing if the line was not added by the app. */
  static async open(
    content: PageContent,
    text: PageText,
    fonts: DocumentFonts,
    line: TextLine,
    stepId: StepId,
    canPush?: boolean,
  ): Promise<BlockSession | undefined> {
    const { page, pdfium } = content;
    const object = text.glyphs.get(line)?.find(Boolean)?.object;
    const number = object && readBlockRow(pdfium, object)?.block;
    const objects = [...readBlockRows(content)]
      .filter(([, { block }]) => block === number)
      .toSorted(([, a], [, b]) => a.row - b.row);

    if (number === undefined) {
      return undefined;
    }
    const [[firstObject, { row }]] = objects;
    const info = fonts.getInfo(pdfium.FPDFTextObj_GetFont(firstObject));

    if (!info.isFallback) {
      return undefined;
    }
    const size = readFontSize(content, firstObject);
    const matrix = multiply(
      [1, 0, 0, 1, 0, getBaseline(info.family, row) * size],
      readMatrix(pdfium, firstObject),
    );
    const block: Block = {
      matrix,
      number,
      rows: Array.from({ length: objects.at(-1)![1].row + 1 }, (_, index) => {
        const rowObject = objects.find(([, other]) => other.row === index);

        // PDFium leaves out some of the spaces
        return (
          (rowObject && text.objects.get(rowObject[0])?.letters)?.map(
            (letter) => letter || ' ',
          ) ?? []
        );
      }),
      style: {
        color: getTextColor(pdfium, firstObject),
        font: info.family,
        isBold: info.isBold,
        isItalic: info.isItalic,
        size: size * getScale(multiply(matrix, page.matrix)),
      },
    };

    return new BlockSession(
      content,
      fonts,
      stepId,
      {
        block,
        edit: createEdit(content, block, await layOut(content, fonts, block)),
        objects: objects.map(([rowObject]) => rowObject),
        shift: 0,
      },
      canPush,
    );
  }

  getEdit(): TextEdit {
    return this.state.edit;
  }

  async update({ style: changes, text }: TextChanges): Promise<TextEdit> {
    const { content, fonts, index, otherObjects, state: previousState } = this;
    const { block } = previousState;
    const style = { ...block.style, ...changes };
    const newBlock: Block = {
      ...block,
      rows: text?.split(/\r\n|\r|\n/).map(toLetters) ?? block.rows,
      style: {
        ...style,
        font: style.font === 'original' ? block.style.font : style.font,
      },
    };
    const layout = await layOut(content, fonts, newBlock);

    if (
      content.readObjects().join() !==
      otherObjects.toSpliced(index, 0, ...previousState.objects).join()
    ) {
      throw new Error('This text changed in the meantime. Click on it again.');
    }
    const edit = createEdit(content, newBlock, layout);
    const growth =
      (newBlock.rows.length - this.rowCount) * ROW_HEIGHT * newBlock.style.size;
    const pusher = growth > 0 ? this.getPusher(edit) : this.pusher;
    const state: State = {
      block: newBlock,
      edit,
      objects: createObjects(content, newBlock, layout),
      shift: pusher?.getShift(growth) ?? 0,
    };

    content.setReplacedId(previousState.objects, state.objects);
    content.change(
      otherObjects.toSpliced(index, 0, ...state.objects),
      this.stepId,
      {
        redo: () => {
          this.state = state;
          pusher?.push(state.shift);
        },
        undo: () => {
          this.state = previousState;
          pusher?.push(previousState.shift);
        },
      },
    );
    if (pusher?.isOver(growth)) {
      edit.notice ??=
        'There is no room left under the text: its new lines go over what is there.';
    }
    return edit;
  }

  /** From the first lines of the new text, with the width of all of them. */
  private getPusher({ lines, style: { font, size } }: TextEdit): null | Pusher {
    const { content, otherObjects, rowCount, state } = this;

    if (this.pusher === undefined) {
      const [line] = lines;
      const text = readPageText(content);
      const isOwn = (other: TextLine) =>
        text.glyphs
          .get(other)
          ?.every((glyph) => !glyph || state.objects.includes(glyph.object));
      const spacing = ROW_HEIGHT * size;
      const baseline = line.y + HEIGHTS[getFamily({ font })].ascent * size;

      this.pusher =
        createPusher(
          content,
          { ...text, lines: text.lines.filter((other) => !isOwn(other)) },
          line,
          {
            baseline: baseline + (rowCount - 1) * spacing,
            box: {
              height: (rowCount - 1) * spacing + (ASCENT + DESCENT) * size,
              width: Math.max(...lines.map(({ width }) => width)),
              x: line.x,
              y: baseline - ASCENT * size,
            },
            kind: 'added',
            size,
            spacing,
          },
          otherObjects,
        ) ?? null;
    }
    return this.pusher;
  }
}

function createEdit(
  { page }: PageContent,
  { matrix, style }: Block,
  { rows, size }: Layout,
): TextEdit {
  const shownMatrix = multiply(matrix, page.matrix);
  const family = getFamily(style);
  const { ascent, descent } = HEIGHTS[family];
  const lines = rows.map(({ letters, positions }, rowIndex): TextLine => {
    const baseline = getBaseline(family, rowIndex);
    const top = -(baseline - ascent) * size;
    const frame = toFrame(
      shownMatrix,
      { x: 0, y: top },
      { x: 1, y: top },
      { x: 0, y: -(baseline + descent) * size },
    );

    return {
      ...frame,
      id: rowIndex,
      letters: letters.map((letter, index) => ({
        charIndex: index,
        end: positions[index + 1] * frame.width,
        start: positions[index] * frame.width,
        text: letter,
      })),
      separator: '\n',
      width: positions.at(-1)! * frame.width,
    };
  });

  return {
    canBreak: true,
    fontName: getFallbackFontName({ ...style, family }).replace('-', ' '),
    lines,
    notice: isPastEdge(page, lines)
      ? 'The text goes past the edge of the page. Shift+Enter starts a new line.'
      : undefined,
    style,
  };
}

function createObjects(
  content: PageContent,
  { matrix, number, style }: Block,
  { font, rows, size }: Layout,
): PageObjectHandle[] {
  return rows.flatMap(({ codes, letters, positions }, row) => {
    if (letters.join('').trim() === '') {
      return [];
    }
    const baseline = getBaseline(getFamily(style), row) * size;
    const object = createText(content, {
      codes,
      font,
      matrix: multiply([1, 0, 0, 1, 0, -baseline], matrix),
      positions: positions.slice(0, -1),
      size,
    });

    setTextColor(content.pdfium, object, style.color);
    markBlockRow(content, object, { block: number, row });
    return [object];
  });
}

/** From the top of the text, for a size of 1. */
function getBaseline(family: FallbackFont['family'], row: number): number {
  return HEIGHTS[family].ascent + row * ROW_HEIGHT;
}

function getFamily({ font }: Pick<TextStyle, 'font'>): FallbackFont['family'] {
  return font === 'original' ? 'sans' : font;
}

function getScale([, , c, d]: Matrix): number {
  return Math.hypot(c, d);
}

async function layOut(
  { page }: PageContent,
  fonts: DocumentFonts,
  { matrix, rows, style }: Block,
): Promise<Layout> {
  const font = await fonts.getFallbackFont({
    ...style,
    family: getFamily(style),
  });
  const size = style.size / getScale(multiply(matrix, page.matrix));

  return {
    font,
    rows: rows.map((letters) => {
      const codes = letters.map((letter) =>
        fonts.getFallbackCode(font, letter),
      );
      const positions = [0];

      codes.forEach((code, index) =>
        positions.push(positions[index] + fonts.getWidth(font, code) * size),
      );
      return { codes, letters, positions };
    }),
    size,
  };
}
