import { type StepId } from '../../../types/Document';
import { type RecognizedText, type RecognizedWord } from '../../../types/Text';
import { getDistance, toPagePoint } from '../../../utils/frames';
import { type Engine } from '../../core/Engine';
import { getFrameMatrix, invert, multiply } from '../../core/geometry';
import { type FontHandle, type PageObjectHandle } from '../../core/handles';
import { readTextLines } from '../../core/readTextLines';
import { createText } from '../content/createText';
import { checkObjectMemory } from '../content/objectMemory';
import { editContent, type PageContent } from '../content/PageContent';
import { getDocumentFonts } from '../fonts/DocumentFonts';
import { HEIGHTS } from '../text/BlockSession';
import { TEXT_MODE } from '../text/textColor';
import { appendObjects } from './helpers/appendObjects';

const { ascent, descent } = HEIGHTS.sans;
/** Several letters drawn as one, such as fi. */
const LIGATURES = /[\ufb00-\ufb06]/g;

/** Nothing is added where the page already has a text. */
export async function addRecognizedText(
  engine: Engine,
  { pageId, version, words }: RecognizedText,
  stepId: StepId,
): Promise<number | undefined> {
  const { document, pdfium } = engine;
  const fonts = getDocumentFonts(engine);
  const font = await fonts.getFallbackFont({
    family: 'sans',
    isBold: false,
    isItalic: false,
  });
  const page = document.state.pages.find(({ id }) => id === pageId);

  if (page?.version !== version) {
    return undefined;
  }
  checkObjectMemory(pdfium);

  const lines = readTextLines(pdfium, document.getPage(pageId));
  const newWords = words.flatMap(({ frame, text }) => {
    const center = toPagePoint(frame, {
      x: frame.width / 2,
      y: frame.height / 2,
    });
    const codes = Array.from(
      text.replace(LIGATURES, (letter) => letter.normalize('NFKC')),
    ).flatMap((letter) => fonts.findCode(font, letter) ?? []);

    return text.trim() !== '' &&
      codes.length > 0 &&
      lines.every((line) => getDistance(line, center) > 0)
      ? [{ codes, frame, text }]
      : [];
  });

  if (newWords.length > 0) {
    if (lines.length > 0) {
      // The whole page is written again: the words would have the spacing that its text leaves
      editContent(engine, pageId);
    }
    appendObjects(
      engine,
      pageId,
      (content) =>
        newWords.map((word) =>
          createWord(content, font, word, (code) => fonts.getWidth(font, code)),
        ),
      stepId,
    );
  }
  return newWords.length;
}

/** The letters are as wide as the word is in the picture, so that they are selected where they are seen. */
function createWord(
  content: PageContent,
  font: FontHandle,
  { codes, frame, text }: RecognizedWord & { codes: number[] },
  getWidth: (code: number) => number,
): PageObjectHandle {
  const size = frame.height / (ascent + descent);
  const positions = [0];

  codes.forEach((code, index) =>
    positions.push(positions[index] + getWidth(code) * size),
  );
  const width = positions[codes.length - (text.endsWith(' ') ? 1 : 0)];
  const object = createText(content, {
    codes,
    font,
    matrix: multiply(
      [1 / width, 0, 0, -1 / frame.height, 0, ascent / (ascent + descent)],
      multiply(getFrameMatrix(frame), invert(content.page.matrix)),
    ),
    positions: positions.slice(0, -1),
    size,
  });

  content.pdfium.FPDFTextObj_SetTextRenderMode(object, TEXT_MODE.invisible);
  return object;
}
