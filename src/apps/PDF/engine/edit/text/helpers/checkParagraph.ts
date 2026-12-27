import { type Box } from '../../../../types/Geometry';
import { type TextLine } from '../../../../types/Text';
import { mergeFrames } from '../../../../utils/frames';
import { getLettersFrame } from '../../../../utils/getLettersFrame';
import { drawPage } from '../../../core/drawPage';
import { getFrameBox } from '../../../core/geometry';
import { type PageObjectHandle } from '../../../core/handles';
import { type PageContent } from '../../content/PageContent';
import { isClear, withObjects } from './isClear';

/** In pixels per point. */
const SCALE = 1.5;

/**
 * Refuses the paragraphs whose words cannot move, as some of them are hidden or
 * go with what is drawn around. `otherObjects` are the ones that the page draws
 * without the text.
 */
export function checkParagraph(
  content: PageContent,
  lines: TextLine[],
  otherObjects: PageObjectHandle[],
): void {
  const { page, pdfium } = content;
  const area = getFrameBox(mergeFrames(lines));
  const draw = () => drawPage(pdfium, page, SCALE, area);
  const { height, pixels, scale, width } = draw();
  const colors = new Uint32Array(pixels.buffer);

  withObjects(content, otherObjects, () => {
    const otherColors = new Uint32Array(draw().pixels.buffer);
    /** Whether the page looks different there without the text. */
    const isDrawn = (box: Box) => {
      const top = Math.max(0, Math.floor((box.y - area.y) * scale));
      const bottom = Math.min(
        height,
        Math.ceil((box.y + box.height - area.y) * scale),
      );
      const left = Math.max(0, Math.floor((box.x - area.x) * scale));
      const right = Math.min(
        width,
        Math.ceil((box.x + box.width - area.x) * scale),
      );

      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          if (colors[y * width + x] !== otherColors[y * width + x]) {
            return true;
          }
        }
      }
      return false;
    };

    if (!isClear(content, area)) {
      throw new Error('Something is drawn between the words of this text.');
    }
    if (!lines.flatMap(getWordBoxes).every(isDrawn)) {
      throw new Error('Some words of this text are not visible.');
    }
  });
}

function getWordBoxes(line: TextLine): Box[] {
  const { letters } = line;
  const isBlank = (index: number) => letters.at(index)?.text.trim() === '';
  const boxes: Box[] = [];
  let first = 0;

  letters.forEach((_, index) => {
    if (isBlank(index)) {
      first = index + 1;
    } else if (index === letters.length - 1 || isBlank(index + 1)) {
      boxes.push(getFrameBox(getLettersFrame(line, first, index)));
    }
  });
  return boxes;
}
