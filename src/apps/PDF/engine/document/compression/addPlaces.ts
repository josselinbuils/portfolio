import { type Box } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { multiply } from '../../core/geometry';
import { getShownBox } from '../../edit/content/getBounds';
import {
  OBJECT_TYPE,
  PageContent,
  readMatrix,
} from '../../edit/content/PageContent';
import { readPixelSize } from '../../edit/pictures/readPixelSize';
import { getPageValue } from '../saving/getPage';
import { type ObjectFile } from '../saving/ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from '../saving/parsePDFValue';
import { type Picture } from './findPictures';

/** Where a picture is the largest. */
export type Place = {
  box: Box;
  pageId: PageId;
  /** Of one pixel of the picture, in points. */
  pixelSize: number;
};

export type Places = {
  /** They are also drawn by something whose size is not known, such as a pattern or an annotation. */
  hiddenNumbers: Set<number>;
  largest: Map<number, Place>;
};

/** Looks at how large a page shows its pictures. */
export function addPlaces(
  engine: Engine,
  file: ObjectFile,
  pictures: Map<number, Picture>,
  pageId: PageId,
  { hiddenNumbers, largest }: Places,
): void {
  const { document, pdfium } = engine;
  const page = file.getDictionary(
    new PDFReference(
      pdfium.EPDFDoc_GetPageObjectNumberByIndex(document.handle, pageId),
    ),
  );
  // Damaged
  if (!page) {
    return;
  }
  const drawnNumbers = new Set<number>();
  const visitedValues = new Map([
    [drawnNumbers, new Set<PDFDictionary>()],
    [hiddenNumbers, new Set<PDFDictionary>()],
  ]);

  /** Follows what the resources of a page, or of what it draws, lead to. */
  const visit = (value: PDFValue | undefined, numbers: Set<number>): void => {
    const resources = file.getDictionary(value);

    if (!resources || visitedValues.get(numbers)?.has(resources)) {
      return;
    }
    visitedValues.get(numbers)?.add(resources);

    file.getDictionary(resources.get('XObject'))?.forEach((item) => {
      const drawing = file.getDictionary(item);

      if (
        item instanceof PDFReference &&
        drawing?.get('Subtype') === '/Image'
      ) {
        const mask = drawing.get('SMask');
        numbers.add(item.number);

        if (numbers === hiddenNumbers && mask instanceof PDFReference) {
          numbers.add(mask.number);
        }
      } else {
        visit(drawing?.get('Resources'), numbers);
      }
    });
    file.getDictionary(resources.get('ExtGState'))?.forEach((item) => {
      const mask = file.getDictionary(file.getDictionary(item)?.get('SMask'));
      visit(
        file.getDictionary(mask?.get('G'))?.get('Resources'),
        hiddenNumbers,
      );
    });
    ['Font', 'Pattern'].forEach((key) =>
      file
        .getDictionary(resources.get(key))
        ?.forEach((item) =>
          visit(file.getDictionary(item)?.get('Resources'), hiddenNumbers),
        ),
    );
  };

  visit(getPageValue(file, page, 'Resources'), drawnNumbers);
  file.getArray(page.get('Annots'))?.forEach((annotation) =>
    file
      .getDictionary(file.getDictionary(annotation)?.get('AP'))
      ?.forEach((item) => {
        const look = file.getDictionary(item);
        visit(look?.get('Resources'), hiddenNumbers);
        // One for each state
        look?.forEach((state) =>
          visit(file.getDictionary(state)?.get('Resources'), hiddenNumbers),
        );
      }),
  );
  if (drawnNumbers.size === 0) {
    return;
  }
  const shownPlaces = readPlaces(engine, pageId);

  for (const number of drawnNumbers) {
    const picture = file.getDictionary(new PDFReference(number));
    const height = Number(file.resolve(picture?.get('Height')));
    const width = Number(file.resolve(picture?.get('Width')));
    // The page does not tell which one it draws, only its size in pixels
    const place = shownPlaces.get(`${width}x${height}`);
    const mask = picture?.get('SMask');

    if (place) {
      keepLargest(largest, number, place);

      if (mask instanceof PDFReference) {
        const maskPicture = pictures.get(mask.number);

        if (maskPicture) {
          keepLargest(largest, mask.number, {
            ...place,
            pixelSize:
              place.pixelSize *
              Math.max(width / maskPicture.width, height / maskPicture.height),
          });
        }
      }
    }
  }
}

function keepLargest<Key>(
  places: Map<Key, Place>,
  key: Key,
  place: Place,
): void {
  if (place.pixelSize > (places.get(key)?.pixelSize ?? 0)) {
    places.set(key, place);
  }
}

/** The largest one for each size in pixels. */
function readPlaces(engine: Engine, pageId: PageId): Map<string, Place> {
  const { document, pdfium } = engine;

  return document.visitPage(pageId, (page) => {
    const places = new Map<string, Place>();
    const content = new PageContent(engine, page);
    const objects = [
      ...content
        .readObjects()
        .map((object) => ({ matrix: page.matrix, object })),
      ...[...content.readFormChildren()].map(([object, { matrices }]) => ({
        matrix: multiply(matrices[matrices.length - 1], page.matrix),
        object,
      })),
    ];

    for (const { matrix, object } of objects) {
      if (pdfium.FPDFPageObj_GetType(object) === OBJECT_TYPE.picture) {
        const { pixelHeight, pixelWidth } = readPixelSize(content, object);
        const [a, b, c, d] = multiply(readMatrix(pdfium, object), matrix);

        keepLargest(places, `${pixelWidth}x${pixelHeight}`, {
          box: getShownBox(pdfium, object, matrix),
          pageId,
          pixelSize: Math.max(
            Math.hypot(a, b) / pixelWidth,
            Math.hypot(c, d) / pixelHeight,
          ),
        });
      }
    }
    return places;
  });
}
