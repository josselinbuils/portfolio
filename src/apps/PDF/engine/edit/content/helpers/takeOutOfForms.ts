import { drawPage } from '../../../core/drawPage';
import { type Matrix } from '../../../core/geometry';
import { type PageHandle, type PageObjectHandle } from '../../../core/handles';
import { LoadedPage } from '../../../core/LoadedPage';
import { type Pdfium } from '../../../core/loadPdfium';
import { comparePictures } from '../comparePictures';
import { checkLayers } from '../marks';
import { type FormChild, OBJECT_TYPE, type PageContent } from '../PageContent';
import { transformObject } from '../transformObject';

/** Where an object is, in the page and in any copy of it. */
type Place = {
  /** In the page, then in each form. */
  indexes: number[];
  /** From the space of the form that holds it to the one of the page. */
  matrix?: Matrix;
  /** The form of the page that holds it, or itself. */
  root: PageObjectHandle;
};

type TakenObjects = {
  /** What replaces each form of the page. */
  forms: Map<PageObjectHandle, PageObjectHandle[]>;
  /** The object of the page that replaces each child of a form. */
  taken: Map<PageObjectHandle, PageObjectHandle>;
};

/** Of pixels, that can look different because of the rounding of the edges. */
const MAX_DIFFERENCE = 10;
/** In pixels per point. */
const SCALE = 1.5;

/**
 * Takes objects out of the forms that draw them, whose other uses do not
 * change. The page still draws its own objects at the end: it has to draw the
 * result instead, which is refused if it does not look the same.
 */
export function takeOutOfForms(
  content: PageContent,
  children: Map<PageObjectHandle, FormChild>,
): TakenObjects {
  if (children.size === 0) {
    return { forms: new Map(), taken: new Map() };
  }
  const { engine, page, pdfium } = content;
  const { handle: document } = engine.document;

  checkLayers(pdfium, [
    ...children.keys(),
    ...[...children.values()].flatMap(({ forms }) => forms),
  ]);
  const objects = content.readObjects();
  const picture = drawPage(pdfium, page, SCALE);
  const visitCopy = <Result>(
    callback: (copy: LoadedPage) => Result,
  ): Result => {
    const copy = new LoadedPage(pdfium, document, page.id);

    try {
      return callback(copy);
    } finally {
      copy.close();
    }
  };

  // The copies are read from the document
  pdfium.FPDFPage_GenerateContent(page.handle);

  const forms = getFormPlaces(objects, children);
  const result = visitCopy((copy) =>
    takeFromCopy(content, copy, forms, getChildPlaces(objects, children)),
  );
  const pageIndex = pdfium.FPDF_GetPageCount(document);
  const sharingPage = pdfium.FPDFPage_New(document, pageIndex, 100, 100);

  try {
    // A form is written again in its own place, unless something else uses it
    for (const place of forms.values()) {
      visitCopy(({ handle }) => {
        const found = findObject(pdfium, handle, place);

        removeObject(pdfium, handle, found);
        pdfium.FPDFPage_InsertObjectAtIndex(sharingPage, found.object, 0);
      });
    }
    pdfium.FPDFPage_GenerateContent(sharingPage);
    content.setObjects(
      objects.flatMap((object) => result.forms.get(object) ?? [object]),
    );
    pdfium.FPDFPage_GenerateContent(page.handle);
  } finally {
    pdfium.FPDF_ClosePage(sharingPage);
    pdfium.FPDFPage_Delete(document, pageIndex);
  }
  const difference = visitCopy((copy) =>
    comparePictures(picture, drawPage(pdfium, copy, SCALE)),
  );
  content.setObjects(objects);

  if (difference > MAX_DIFFERENCE) {
    throw new Error(
      'This text cannot be changed without altering the drawing it belongs to.',
    );
  }
  return result;
}

/** With the form that holds it, if any. */
function findObject(
  pdfium: Pdfium,
  page: PageHandle,
  { indexes: [first, ...others] }: Place,
): { form?: PageObjectHandle; object: PageObjectHandle } {
  let form: PageObjectHandle | undefined;
  let object = pdfium.FPDFPage_GetObject(page, first);

  for (const index of others) {
    form = object;
    object = pdfium.FPDFFormObj_GetObject(form, index);
  }
  return { form, object };
}

function getChildPlaces(
  objects: PageObjectHandle[],
  children: Map<PageObjectHandle, FormChild>,
): Map<PageObjectHandle, Place> {
  return new Map(
    [...children].map(([child, { forms, indexes, matrices }]) => [
      child,
      {
        indexes: [objects.indexOf(forms[0]), ...indexes],
        matrix: matrices.at(-1),
        root: forms[0],
      },
    ]),
  );
}

/** The forms that hold the children, those that hold other ones first. */
function getFormPlaces(
  objects: PageObjectHandle[],
  children: Map<PageObjectHandle, FormChild>,
): Map<PageObjectHandle, Place> {
  return new Map(
    [...children.values()]
      .flatMap(({ forms, indexes, matrices }) =>
        forms.map((form, depth): [PageObjectHandle, Place] => [
          form,
          {
            indexes: [objects.indexOf(forms[0]), ...indexes.slice(0, depth)],
            matrix: depth > 0 ? matrices[depth - 1] : undefined,
            root: forms[0],
          },
        ]),
      )
      .toSorted(([, a], [, b]) => a.indexes.length - b.indexes.length),
  );
}

/** Gives the objects of the copy of a form the identifiers of the original ones. */
function keepIds(
  content: PageContent,
  form: PageObjectHandle,
  copy: PageObjectHandle,
): void {
  const { pdfium } = content;

  for (let index = 0; index < pdfium.FPDFFormObj_CountObjects(form); index++) {
    const child = pdfium.FPDFFormObj_GetObject(form, index);
    const copiedChild = pdfium.FPDFFormObj_GetObject(copy, index);

    content.setId(copiedChild, content.getChildId(form, child, index));

    if (pdfium.FPDFPageObj_GetType(child) === OBJECT_TYPE.form) {
      keepIds(content, child, copiedChild);
    }
  }
}

function removeObject(
  pdfium: Pdfium,
  page: PageHandle,
  { form, object }: ReturnType<typeof findObject>,
): void {
  if (form) {
    pdfium.FPDFFormObj_RemoveObject(form, object);
  } else {
    pdfium.FPDFPage_RemoveObject(page, object);
  }
}

function takeFromCopy(
  content: PageContent,
  { handle }: LoadedPage,
  forms: Map<PageObjectHandle, Place>,
  children: Map<PageObjectHandle, Place>,
): TakenObjects {
  const { pdfium } = content;
  const result: TakenObjects = { forms: new Map(), taken: new Map() };
  // Before the removals, that change the indexes
  const found = [...forms, ...children].map(([source, place]) => ({
    ...findObject(pdfium, handle, place),
    ...place,
    source,
  }));

  for (const { object, source } of found.slice(0, forms.size)) {
    keepIds(content, source, object);
  }
  for (const { form, matrix, object, root, source } of found) {
    removeObject(pdfium, handle, { form, object });

    if (matrix) {
      transformObject(pdfium, object, matrix);
    }
    content.setId(object, content.getId(source));
    result.forms.set(root, [...(result.forms.get(root) ?? []), object]);
    result.taken.set(source, object);
  }
  return result;
}
