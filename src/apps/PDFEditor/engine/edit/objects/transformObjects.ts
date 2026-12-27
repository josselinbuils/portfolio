import { type StepId } from '../../../types/Document';
import { type Frame } from '../../../types/Geometry';
import { type ObjectId } from '../../../types/PageObject';
import {
  getFrameMatrix,
  invert,
  type Matrix,
  multiply,
} from '../../core/geometry';
import { hasPattern } from '../content/objectMemory';
import {
  OBJECT_TYPE,
  type PageContent,
  readMatrix,
} from '../content/PageContent';
import { transformObject } from '../content/transformObject';
import { findObjects } from './findObjects';

/** Moves, resizes and turns some objects as what takes a frame to another one. */
export function transformObjects(
  content: PageContent,
  ids: ObjectId[],
  from: Frame,
  to: Frame,
  stepId?: StepId,
): void {
  const { engine, page, pdfium } = content;
  const { objects, selected } = findObjects(content, ids);

  if (
    selected.some(
      (object) =>
        pdfium.FPDFPageObj_GetType(object) !== OBJECT_TYPE.picture &&
        pdfium.FPDFPageObj_GetType(object) !== OBJECT_TYPE.form &&
        hasPattern(pdfium, engine.document.handle, object),
    )
  ) {
    throw new Error(
      'This drawing is filled with a pattern that would not move with it.',
    );
  }
  const matrix = multiply(
    multiply(page.matrix, getTransformation(from, to)),
    invert(page.matrix),
  );
  const matrices = new Map(
    selected
      .filter(
        (object) => pdfium.FPDFPageObj_GetType(object) !== OBJECT_TYPE.shading,
      )
      .map((object) => [object, readMatrix(pdfium, object)]),
  );

  if (!invert(matrix).every(Number.isFinite)) {
    throw new Error('This size is too small.');
  }
  content.change(objects, stepId, {
    redo: () =>
      selected.forEach((object) => transformObject(pdfium, object, matrix)),
    undo: () => {
      const inverse = invert(matrix);

      selected.forEach((object) => transformObject(pdfium, object, inverse));
      // Without what is lost by rounding
      matrices.forEach((previousMatrix, object) =>
        pdfium.withMemory((allocator) =>
          pdfium.FPDFPageObj_SetMatrix(
            object,
            allocator.floats(previousMatrix),
          ),
        ),
      );
    },
  });
}

function getTransformation(from: Frame, to: Frame): Matrix {
  // A straight line has no width or no height
  const height = from.height || 1;
  const width = from.width || 1;

  return multiply(
    invert(getFrameMatrix({ ...from, height, width })),
    getFrameMatrix({
      ...to,
      height: from.height ? to.height : height,
      width: from.width ? to.width : width,
    }),
  );
}
