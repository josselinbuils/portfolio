import { type StepId } from '../../../types/Document';
import { type PageId } from '../../../types/Page';
import { type ObjectId } from '../../../types/PageObject';
import { checkPermission } from '../../core/checkPermission';
import { type Engine } from '../../core/Engine';
import { type Matrix, multiply } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { type LoadedPage } from '../../core/LoadedPage';
import { type Pdfium } from '../../core/loadPdfium';
import { checkRewriting } from './checkRewriting';
import { checkObjectMemory, NO_STREAM, writeStream } from './objectMemory';
import { mergeStreams, readPageObjects } from './pageObjects';

/** An object of a form, which is itself drawn by the page or by another form. */
export type FormChild = {
  /** From the one drawn by the page. */
  forms: PageObjectHandle[];
  /** Index of each next form in the previous one, then of the object in the last one. */
  indexes: number[];
  /** From the space of each form to the one of the page. */
  matrices: Matrix[];
};

export const OBJECT_TYPE = {
  form: 5,
  path: 2,
  picture: 3,
  shading: 4,
  text: 1,
} as const;

const editedContents = new WeakMap<LoadedPage, PageContent>();

/** The objects that a page draws, the last ones in front of the others. */
export class PageContent {
  readonly pdfium: Pdfium;

  private readonly ids = new Map<PageObjectHandle, ObjectId>();

  private newObjectsCount = 0;

  constructor(
    readonly engine: Engine,
    readonly page: LoadedPage,
  ) {
    this.pdfium = engine.pdfium;
    this.readObjects().forEach((object, index) =>
      this.ids.set(object, `o${index}`),
    );
  }

  /** Gives the page its new list of objects, and records it with what else has to be done. */
  change(
    objects: PageObjectHandle[],
    stepId?: StepId,
    { redo, undo }: { redo?: () => void; undo?: () => void } = {},
  ): void {
    const previousObjects = this.readObjects();
    let start = 0;
    let end = 0;

    while (
      start < Math.min(previousObjects.length, objects.length) &&
      previousObjects[start] === objects[start]
    ) {
      start++;
    }
    while (
      end < Math.min(previousObjects.length, objects.length) - start &&
      previousObjects.at(-1 - end) === objects.at(-1 - end)
    ) {
      end++;
    }
    const before = previousObjects.slice(start, previousObjects.length - end);
    const after = objects.slice(start, objects.length - end);

    this.engine.document.journal.apply(
      {
        pages: [this.page.id],
        redo: () => {
          this.replaceObjects(start, before.length, after);
          redo?.();
        },
        undo: () => {
          this.replaceObjects(start, after.length, before);
          undo?.();
        },
      },
      stepId,
    );
  }

  getChildId(
    form: PageObjectHandle,
    child: PageObjectHandle,
    index: number,
  ): ObjectId {
    const id = this.ids.get(child) ?? `${this.getId(form)}/${index}`;

    this.ids.set(child, id);
    return id;
  }

  getId(object: PageObjectHandle): ObjectId {
    const id = this.ids.get(object) ?? `n${this.newObjectsCount++}`;

    this.ids.set(object, id);
    return id;
  }

  /** What the forms of the page draw, whatever their depth. */
  readFormChildren(): Map<PageObjectHandle, FormChild> {
    const { pdfium } = this;
    const children = new Map<PageObjectHandle, FormChild>();
    const visit = (
      form: PageObjectHandle,
      forms: PageObjectHandle[] = [],
      indexes: number[] = [],
      matrices: Matrix[] = [],
    ): void => {
      const matrix = readMatrix(pdfium, form);
      const parentMatrix = matrices.at(-1);
      const path = {
        forms: [...forms, form],
        matrices: [
          ...matrices,
          parentMatrix ? multiply(matrix, parentMatrix) : matrix,
        ],
      };
      const count = pdfium.FPDFFormObj_CountObjects(form);

      for (let index = 0; index < count; index++) {
        const child = pdfium.FPDFFormObj_GetObject(form, index);
        const childIndexes = [...indexes, index];

        this.getChildId(form, child, index);
        children.set(child, { ...path, indexes: childIndexes });

        if (pdfium.FPDFPageObj_GetType(child) === OBJECT_TYPE.form) {
          visit(child, path.forms, childIndexes, path.matrices);
        }
      }
    };

    this.readObjects()
      .filter(
        (object) => pdfium.FPDFPageObj_GetType(object) === OBJECT_TYPE.form,
      )
      .forEach((form) => visit(form));
    return children;
  }

  readObjects(): PageObjectHandle[] {
    return readPageObjects(this.pdfium, this.page);
  }

  setId(object: PageObjectHandle, id: ObjectId): void {
    this.ids.set(object, id);
  }

  /** Without recording it. */
  setObjects(objects: PageObjectHandle[]): void {
    this.replaceObjects(0, this.readObjects().length, objects);
  }

  /** What replaces some objects gets the identifier of the first one, unless it is still there. */
  setReplacedId(
    [previous]: PageObjectHandle[],
    objects: PageObjectHandle[],
  ): void {
    if (previous && objects.length > 0 && !objects.includes(previous)) {
      this.setId(objects[0], this.getId(previous));
    }
  }

  /** The objects taken off are kept in memory. */
  private replaceObjects(
    start: number,
    count: number,
    objects: PageObjectHandle[],
  ): void {
    const { page, pdfium } = this;
    const current = this.readObjects().slice(start, start + count);
    const kept = new Set(objects);
    const remove = (index: number) => {
      const [object] = current.splice(index, 1);
      pdfium.FPDFPage_RemoveObject(page.handle, object);
    };

    for (let index = current.length - 1; index >= 0; index--) {
      if (!kept.has(current[index])) {
        remove(index);
      }
    }
    objects.forEach((object, index) => {
      // An object that goes further is put back when its turn comes
      if (current[index] !== object && current[index + 1] === object) {
        remove(index);
      }
      if (current[index] !== object) {
        const currentIndex = current.indexOf(object, index);

        if (currentIndex !== -1) {
          remove(currentIndex);
        }
        writeStream(pdfium, object, NO_STREAM);
        pdfium.FPDFPage_InsertObjectAtIndex(page.handle, object, start + index);
        current.splice(index, 0, object);
      }
    });
    mergeStreams(pdfium, page);
  }
}

/** To change the objects of a page. */
export function editContent(engine: Engine, pageId: PageId): PageContent {
  checkPermission(engine, 'canEdit');

  const page = engine.document.editPage(pageId);
  const content = editedContents.get(page) ?? new PageContent(engine, page);

  editedContents.set(page, content);
  checkObjectMemory(engine.pdfium);
  checkRewriting(engine, page);
  return content;
}

/** To read the objects of a page, during one command. */
export function readContent(engine: Engine, pageId: PageId): PageContent {
  const page = engine.document.getPage(pageId);

  return editedContents.get(page) ?? new PageContent(engine, page);
}

export function readMatrix(pdfium: Pdfium, object: PageObjectHandle): Matrix {
  return pdfium.withMemory((allocator) => {
    const matrix = allocator.empty(24);

    pdfium.FPDFPageObj_GetMatrix(object, matrix);
    return pdfium.readFloats(matrix, 6) as Matrix;
  });
}
