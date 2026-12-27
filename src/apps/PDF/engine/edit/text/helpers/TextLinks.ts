import { type Box } from '../../../../types/Geometry';
import { getRectangle } from '../../../document/annotations/getRectangle';
import { mapAnnotations } from '../../../document/annotations/mapAnnotations';
import { openAnnotation } from '../../../document/annotations/openAnnotation';
import {
  readAnnotationBox,
  readRectangle,
  type Rectangle,
} from '../../../document/annotations/readAnnotationBox';
import { SUBTYPE_LINK } from '../../../document/annotations/subtypes';
import { getPendingChanges } from '../../../document/getPendingChanges';
import { type PageContent } from '../../content/PageContent';
import { type Follower, type WordFollower } from './WordFollower';

type Link = Follower & {
  /** Number of its object. */
  id: number;
  rectangle: Rectangle;
};

/** The links on the words of a text. */
export class TextLinks {
  readonly links: Link[];

  /** The ones of the file. */
  readonly rectangles: Rectangle[];

  constructor(
    private readonly content: PageContent,
    follower: WordFollower,
  ) {
    const { engine, page } = content;
    const { document, pdfium } = engine;
    const { deletedAnnotations } = getPendingChanges(document);

    this.links = mapAnnotations(
      pdfium,
      document.handle,
      page.id,
      (annotation) => {
        const id = pdfium.EPDFAnnot_GetObjectNumber(annotation);
        const link =
          pdfium.FPDFAnnot_GetSubtype(annotation) === SUBTYPE_LINK &&
          !deletedAnnotations.has(id) &&
          follower.attach(readAnnotationBox(engine, page.id, annotation));

        return link
          ? [{ ...link, id, rectangle: readRectangle(pdfium, annotation) }]
          : [];
      },
    );
    this.rectangles = this.links.map(({ rectangle }) => rectangle);
  }

  /** From the boxes of each link, that has a single one. */
  getRectangles(boxes: Box[][]): Rectangle[] {
    const { engine, page } = this.content;
    const { matrix } = engine.document.getPageGeometry(page.id);

    return this.links.map(({ box, rectangle }, index) => {
      const largest = boxes[index].toSorted((a, b) => b.width - a.width).at(0);
      const [left, top] = rectangle;

      if (!largest) {
        // Its words are deleted, undoing brings them back
        return [left, top, left, top];
      }
      return largest === box ? rectangle : getRectangle(matrix, largest);
    });
  }

  write(rectangles: Rectangle[]): void {
    const { engine, page } = this.content;
    const { pdfium } = engine;

    this.links.forEach(({ id }, index) =>
      openAnnotation(engine, page.id, id, (annotation) =>
        pdfium.withMemory((allocator) =>
          pdfium.EPDFAnnot_SetRect(
            annotation,
            allocator.floats(rectangles[index]),
          ),
        ),
      ),
    );
  }
}
