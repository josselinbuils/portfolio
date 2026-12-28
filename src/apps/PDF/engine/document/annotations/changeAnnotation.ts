import {
  type AnnotationChanges,
  type AnnotationId,
} from '../../../types/Annotation';
import { type StepId } from '../../../types/Document';
import { type Point } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { getPointsBox } from '../../core/geometry';
import { type AnnotationHandle } from '../../core/handles';
import {
  type AnnotationProperties,
  readAnnotationProperties,
  writeAnnotationProperties,
} from './annotationProperties';
import {
  hasOriginalAppearance,
  keepAppearance,
  readInsets,
  restoreAppearance,
} from './appearances';
import { FLAG_NO_ROTATE } from './flags';
import { getRectangle } from './getRectangle';
import { openAnnotation } from './openAnnotation';
import { readAnnotationBox, type Rectangle } from './readAnnotationBox';
import { getAnnotationType, isLocked } from './readAnnotations';
import {
  getPointsKey,
  isDrawnInRectangle,
  SUBTYPE_FREE_TEXT,
  SUBTYPE_STAMP,
} from './subtypes';

type Change = {
  /** Redrawn, or put back as PDFium stretches it when the corners are written. */
  isAppearanceWritten: boolean;
  isRedrawn: boolean;
  next: AnnotationProperties;
  previous: AnnotationProperties;
  wasOriginal: boolean;
};

/** In points: less is only rounding. */
const SIZE_TOLERANCE = 0.01;

export function changeAnnotation(
  engine: Engine,
  pageId: PageId,
  id: AnnotationId,
  changes: AnnotationChanges,
  stepId?: StepId,
): void {
  const { document } = engine;

  const { isAppearanceWritten, isRedrawn, next, previous, wasOriginal } =
    openAnnotation(engine, pageId, id, (annotation) =>
      getChange(engine, pageId, annotation, changes),
    );

  document.journal.apply(
    {
      pages: [pageId],
      redo: () =>
        openAnnotation(engine, pageId, id, (annotation) =>
          writeAnnotation(engine, annotation, previous, next, {
            isAppearanceWritten,
            isOriginal: wasOriginal && !isRedrawn,
          }),
        ),
      undo: () =>
        openAnnotation(engine, pageId, id, (annotation) =>
          writeAnnotation(engine, annotation, next, previous, {
            isAppearanceWritten,
            isOriginal: wasOriginal,
          }),
        ),
    },
    stepId,
  );
}

/** `isOriginal` tells whether it then looks as in the file. */
export function writeAnnotation(
  engine: Engine,
  annotation: AnnotationHandle,
  from: AnnotationProperties,
  to: AnnotationProperties,
  {
    isAppearanceWritten,
    isOriginal,
  }: Pick<Change, 'isAppearanceWritten'> & { isOriginal: boolean },
): void {
  const { pdfium } = engine;

  if (isAppearanceWritten) {
    keepAppearance(engine, annotation);
  }
  writeAnnotationProperties(pdfium, annotation, to, from);

  if (isAppearanceWritten && isOriginal) {
    restoreAppearance(engine, annotation);
  } else if (isAppearanceWritten) {
    pdfium.EPDFAnnot_ClearRectangleDifferences(annotation);
    pdfium.EPDFAnnot_GenerateAppearance(annotation);
  }
}

/** The lines are thick: the space around their points stays the same. */
function fitPaths(
  paths: Point[][],
  [left, top, right, bottom]: Rectangle,
  [newLeft, newTop, newRight, newBottom]: Rectangle,
): Point[][] {
  const { height, width, x, y } = getPointsBox(paths.flat());
  const getScale = (size: number, change: number) =>
    size > 0 && size + change > 0 ? (size + change) / size : 1;
  const scaleX = getScale(width, newRight - newLeft - (right - left));
  const scaleY = getScale(height, newTop - newBottom - (top - bottom));

  return paths.map((path) =>
    path.map((point) => ({
      x: newLeft + (x - left) + (point.x - x) * scaleX,
      y: newBottom + (y - bottom) + (point.y - y) * scaleY,
    })),
  );
}

function getChange(
  engine: Engine,
  pageId: PageId,
  annotation: AnnotationHandle,
  changes: AnnotationChanges,
): Change {
  const { document, pdfium } = engine;
  const previous = readAnnotationProperties(pdfium, annotation);
  const { matrix } = document.getPageGeometry(pageId);
  const box = readAnnotationBox(engine, pageId, annotation);
  const subtype = pdfium.FPDFAnnot_GetSubtype(annotation);
  const type = getAnnotationType(pdfium, annotation);
  const {
    box: newBox = box,
    color = previous.color,
    lineWidth = previous.lineWidth,
    opacity = previous.opacity,
    text = previous.text,
  } = changes;
  const fillColor =
    'fillColor' in changes ? changes.fillColor : previous.fillColor;

  const isResized =
    Math.abs(newBox.width - box.width) > SIZE_TOLERANCE ||
    Math.abs(newBox.height - box.height) > SIZE_TOLERANCE;
  const isRedrawn =
    color !== previous.color ||
    fillColor !== previous.fillColor ||
    lineWidth !== previous.lineWidth ||
    opacity !== previous.opacity ||
    // What is in a stamp follows its size
    (isResized && subtype !== SUBTYPE_STAMP);

  if (isLocked(pdfium, annotation)) {
    throw new Error('This annotation is locked by its author.');
  }
  if (isRedrawn && (type === 'other' || type === 'signature')) {
    throw new Error('This annotation can only be moved or deleted.');
  }
  if (text !== previous.text && subtype === SUBTYPE_FREE_TEXT) {
    throw new Error('The text of this annotation cannot be changed.');
  }
  const rectangle =
    newBox === box
      ? previous.rectangle
      : getRectangle(
          matrix,
          newBox,
          (pdfium.FPDFAnnot_GetFlags(annotation) & FLAG_NO_ROTATE) !== 0,
        );
  const wasOriginal = hasOriginalAppearance(engine, annotation);
  const insets = isDrawnInRectangle(subtype)
    ? readInsets(engine, annotation)
    : undefined;

  return {
    isAppearanceWritten:
      isRedrawn || (newBox !== box && getPointsKey(subtype) === 'QuadPoints'),
    isRedrawn,
    next: {
      color,
      fillColor,
      lineWidth,
      opacity,
      paths:
        newBox === box
          ? previous.paths
          : fitPaths(previous.paths, previous.rectangle, rectangle),
      rectangle: isRedrawn ? getShapeRectangle(rectangle, insets) : rectangle,
      richText: text === previous.text ? previous.richText : '',
      text,
    },
    previous:
      isRedrawn && !wasOriginal
        ? {
            ...previous,
            rectangle: getShapeRectangle(previous.rectangle, insets),
          }
        : previous,
    wasOriginal,
  };
}

/** What is given to PDFium, that draws the shape in the whole rectangle. */
function getShapeRectangle(
  [left, top, right, bottom]: Rectangle,
  insets = [0, 0, 0, 0],
): Rectangle {
  return [
    left + insets[0],
    top - insets[3],
    right - insets[2],
    bottom + insets[1],
  ];
}
