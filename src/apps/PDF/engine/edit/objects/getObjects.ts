import { type Box, type Frame } from '../../../types/Geometry';
import { type PageObject } from '../../../types/PageObject';
import { getFrameBox, getPointsBox, multiply } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { getShownBox } from '../content/getBounds';
import {
  OBJECT_TYPE,
  type PageContent,
  readMatrix,
} from '../content/PageContent';
import { type PageText, readPageText } from '../content/readPageText';
import { readPixelSize } from '../pictures/readPixelSize';
import { TEXT_MODE } from '../text/textColor';
import { getPictureFrame } from './getPictureFrame';
import { readTextItems } from './readTextItems';

/** What can be selected in a page, in the order of what is drawn. */
export function getObjects(content: PageContent): PageObject[] {
  const { page, pdfium } = content;
  const text = readPageText(content);
  const formChildren = content.readFormChildren();
  const texts = new Map<PageObjectHandle, PageObject[]>();

  for (const { id, lines } of readTextItems(content, text)) {
    const object = getFirstObject(text, lines);

    if (object && !isInvisible(content, object)) {
      const holder = formChildren.get(object)?.forms[0] ?? object;

      texts.set(holder, [
        ...(texts.get(holder) ?? []),
        {
          frame: getLinesFrame(lines),
          id,
          lineIds: lines.map((line) => line.id),
          type: 'text',
        },
      ]);
    }
  }

  return content.readObjects().flatMap((object): PageObject[] => {
    const type = pdfium.FPDFPageObj_GetType(object);
    const ownTexts = texts.get(object) ?? [];

    if (type === OBJECT_TYPE.text) {
      return ownTexts;
    }
    const isPicture = type === OBJECT_TYPE.picture;
    const frame = isPicture
      ? getPictureFrame(multiply(readMatrix(pdfium, object), page.matrix))
      : { ...getShownBox(pdfium, object, page.matrix), angle: 0 };

    if (!isShown(frame, page.box)) {
      return ownTexts;
    }
    const base = { frame, id: content.getId(object) };

    return [
      isPicture
        ? { ...base, ...readPixelSize(content, object), type: 'picture' }
        : { ...base, type: type === OBJECT_TYPE.form ? 'group' : 'drawing' },
      ...ownTexts,
    ];
  });
}

function getFirstObject(
  { glyphs }: PageText,
  lines: PageText['lines'],
): PageObjectHandle | undefined {
  return lines
    .flatMap((line) => glyphs.get(line) ?? [])
    .find((glyph) => glyph !== undefined)?.object;
}

/** That of the line, or the box around several ones if they are upright. */
function getLinesFrame([line, ...others]: PageText['lines']): Frame {
  const { angle, height, width, x, y } = line;

  if (others.length === 0) {
    return { angle, height, width, x, y };
  }
  const boxes = [line, ...others].map(getFrameBox);

  return {
    ...getPointsBox(
      boxes.flatMap((box) => [
        box,
        { x: box.x + box.width, y: box.y + box.height },
      ]),
    ),
    angle: 0,
  };
}

/** Such as the text found in a scan, behind its picture. */
function isInvisible(
  { pdfium }: PageContent,
  object: PageObjectHandle,
): boolean {
  return pdfium.FPDFTextObj_GetTextRenderMode(object) === TEXT_MODE.invisible;
}

function isShown(frame: Frame, page: Box): boolean {
  const { height, width, x, y } = getFrameBox(frame);

  return (
    x < page.width &&
    y < page.height &&
    x + width > 0 &&
    y + height > 0 &&
    width + height > 0
  );
}
