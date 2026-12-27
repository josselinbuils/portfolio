import { type Box } from '../../../../types/Geometry';
import { type PageObjectHandle } from '../../../core/handles';
import { getRectangle } from '../../../document/annotations/getRectangle';
import { getShownBox } from '../../content/getBounds';
import { copyLook, hasPattern } from '../../content/objectMemory';
import { OBJECT_TYPE, type PageContent } from '../../content/PageContent';
import { readColor } from '../textColor';
import { type Follower, type WordFollower } from './WordFollower';

type Underline = Follower & { object: PageObjectHandle };

/** Compared to the length of the line, as a cell of a table has some too. */
const MAX_THICKNESS = 0.2;
/** In points. */
const MAX_HEIGHT = 2.5;
const MAX_EXCESS = 2;
const FILL = 1;

/** The lines drawn under some words of a text, or over them. */
export class TextUnderlines {
  readonly underlines: Underline[];

  private readonly createdObjects = new Map<string, PageObjectHandle>();

  constructor(
    private readonly content: PageContent,
    objects: PageObjectHandle[],
    follower: WordFollower,
  ) {
    const { engine, page, pdfium } = content;

    this.underlines = objects.flatMap((object) => {
      if (pdfium.FPDFPageObj_GetType(object) !== OBJECT_TYPE.path) {
        return [];
      }
      const box = getShownBox(pdfium, object, page.matrix);
      const isThin =
        Math.min(box.height, box.width) <
        Math.min(MAX_HEIGHT, MAX_THICKNESS * Math.max(box.height, box.width));
      const underline = isThin && follower.attach(box);

      return underline &&
        follower.getExcess(underline) < MAX_EXCESS &&
        !hasPattern(pdfium, engine.document.handle, object)
        ? [{ ...underline, object }]
        : [];
    });
  }

  /** What replaces each of them, from its boxes. */
  getObjects(boxes: Box[][]): Map<PageObjectHandle, PageObjectHandle[]> {
    return new Map(
      this.underlines.map(({ box, object }, index) => {
        const objects = boxes[index].map((newBox) =>
          newBox === box ? object : this.createObject(object, newBox),
        );

        this.content.setReplacedId([object], objects);
        return [object, objects];
      }),
    );
  }

  private createObject(source: PageObjectHandle, box: Box): PageObjectHandle {
    const { page, pdfium } = this.content;
    const [left, top, right, bottom] = getRectangle(page.matrix, box);
    const key = [source, left, top, right, bottom].join(' ');
    let object = this.createdObjects.get(key);

    if (!object) {
      const [red, green, blue, alpha] = readColor(
        pdfium,
        source,
        !this.isFilled(source),
      );

      object = pdfium.FPDFPageObj_CreateNewRect(
        left,
        bottom,
        right - left,
        top - bottom,
      );
      // What is drawn further would be cut
      copyLook(pdfium, source, object, new Set(['clip']));
      pdfium.FPDFPageObj_SetFillColor(object, red, green, blue, alpha);
      pdfium.FPDFPath_SetDrawMode(object, FILL, 0);
      this.createdObjects.set(key, object);
    }
    return object;
  }

  private isFilled(object: PageObjectHandle): boolean {
    const { pdfium } = this.content;

    return pdfium.withMemory((allocator) => {
      const mode = allocator.empty(8);

      pdfium.FPDFPath_GetDrawMode(object, mode, mode + 4);
      return pdfium.readInts(mode, 1)[0] !== 0;
    });
  }
}
