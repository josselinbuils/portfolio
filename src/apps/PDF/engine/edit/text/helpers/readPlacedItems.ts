import { type AnnotationId } from '../../../../types/Annotation';
import { type Box } from '../../../../types/Geometry';
import { type TextLine } from '../../../../types/Text';
import { getFrameBox } from '../../../core/geometry';
import { type PageObjectHandle } from '../../../core/handles';
import { FLAG_HIDDEN } from '../../../document/annotations/flags';
import { mapAnnotations } from '../../../document/annotations/mapAnnotations';
import { readAnnotationBox } from '../../../document/annotations/readAnnotationBox';
import {
  SUBTYPE_POPUP,
  SUBTYPE_WIDGET,
} from '../../../document/annotations/subtypes';
import { getVisibleBox } from '../../content/getVisibleBox';
import { OBJECT_TYPE, type PageContent } from '../../content/PageContent';
import { type PageText } from '../../content/readPageText';
import { type PlacedItem } from './findFollowing';
import { readRows, type Row } from './readRows';

export type PageItem = PlacedItem & {
  annotationId?: AnnotationId;
  /** Those of the page that draw it. */
  objects: PageObjectHandle[];
};

/** Of the letters of a line, from its baseline, compared to their size. */
export const ASCENT = 0.75;
export const DESCENT = 0.2;

/** On the page, from the place of the line that the ones of the row start from. */
export function getLetterBox(
  { x, y }: TextLine,
  { baseline, end, size, start }: Row,
): Box {
  return {
    height: (ASCENT + DESCENT) * size,
    width: end - start,
    x: x + start,
    y: y + baseline - ASCENT * size,
  };
}

/**
 * All that is on a page but for some lines, `objects` being the ones that it
 * draws without them. The others are upright if they go in the same direction
 * as `origin`.
 */
export function readPlacedItems(
  content: PageContent,
  text: PageText,
  origin: TextLine,
  lines: TextLine[],
  objects: PageObjectHandle[],
): PageItem[] {
  const { pdfium } = content;
  const formChildren = content.readFormChildren();
  const rows = new Map(
    readRows(content, text, origin).map((row) => [row.line, row]),
  );
  const textItems = text.lines
    .filter((line) => !lines.includes(line))
    .map((line): PageItem => {
      const row = rows.get(line);
      const ownObjects = new Set(
        text.glyphs
          .get(line)
          ?.flatMap((glyph) =>
            glyph
              ? (formChildren.get(glyph.object)?.forms[0] ?? glyph.object)
              : [],
          ),
      );

      return {
        box: row ? getLetterBox(origin, row) : getFrameBox(line),
        line: row && {
          baseline: origin.y + row.baseline,
          size: row.size,
          text: row.text,
        },
        objects: [...ownObjects],
        type: 'text',
      };
    });
  const textObjects = new Set(textItems.flatMap((item) => item.objects));

  return [
    ...textItems,
    ...objects.flatMap((object): PageItem[] => {
      const isText = pdfium.FPDFPageObj_GetType(object) === OBJECT_TYPE.text;
      const box =
        isText && textObjects.has(object)
          ? undefined
          : getVisibleBox(content, object);

      // The spaces are not a line on their own
      return box
        ? [{ box, objects: [object], type: isText ? 'mark' : 'drawing' }]
        : [];
    }),
    ...readAnnotations(content),
  ];
}

function readAnnotations({ engine, page }: PageContent): PageItem[] {
  const { document, pdfium } = engine;

  return mapAnnotations(
    pdfium,
    document.handle,
    page.id,
    (annotation): PageItem[] => {
      const subtype = pdfium.FPDFAnnot_GetSubtype(annotation);
      const isHidden =
        (pdfium.FPDFAnnot_GetFlags(annotation) & FLAG_HIDDEN) !== 0;

      return subtype === SUBTYPE_POPUP
        ? []
        : [
            {
              annotationId: pdfium.EPDFAnnot_GetObjectNumber(annotation),
              box: readAnnotationBox(engine, page.id, annotation),
              objects: [],
              type:
                subtype === SUBTYPE_WIDGET && !isHidden ? 'drawing' : 'mark',
            },
          ];
    },
  );
}
