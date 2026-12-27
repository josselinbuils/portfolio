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
import { type PageText, readFontSize } from '../content/readPageText';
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
import { isPastEdge } from './helpers/isPastEdge';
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

  private constructor(
    private readonly content: PageContent,
    private readonly fonts: DocumentFonts,
    private readonly stepId: StepId,
    private state: State,
  ) {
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

    return new BlockSession(content, fonts, stepId, {
      block,
      edit: createEdit(content, block, await layOut(content, fonts, block)),
      objects: [],
    });
  }

  /** Nothing if the line was not added by the app. */
  static async open(
    content: PageContent,
    text: PageText,
    fonts: DocumentFonts,
    line: TextLine,
    stepId: StepId,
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

    return new BlockSession(content, fonts, stepId, {
      block,
      edit: createEdit(content, block, await layOut(content, fonts, block)),
      objects: objects.map(([rowObject]) => rowObject),
    });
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
    const state = {
      block: newBlock,
      edit: createEdit(content, newBlock, layout),
      objects: createObjects(content, newBlock, layout),
    };

    content.setReplacedId(previousState.objects, state.objects);
    content.change(
      otherObjects.toSpliced(index, 0, ...state.objects),
      this.stepId,
      {
        redo: () => {
          this.state = state;
        },
        undo: () => {
          this.state = previousState;
        },
      },
    );
    return state.edit;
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

function getFamily({ font }: TextStyle): FallbackFont['family'] {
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
