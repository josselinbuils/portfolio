import {
  type AnnotationId,
  type NewAnnotation,
} from '../../../types/Annotation';
import { type Box, type Point } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import {
  getFrameCorners,
  getPointsBox,
  invert,
  type Matrix,
  transformPoint,
} from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { formatPDFDate } from '../formatPDFDate';
import {
  type AnnotationProperties,
  writeAnnotationProperties,
  writeAnnotationText,
} from './annotationProperties';
import { keepAppearance } from './appearances';
import { FLAG_NO_ROTATE, FLAG_NO_ZOOM, FLAG_PRINT } from './flags';
import { getRectangle } from './getRectangle';
import { SIGNATURE_SUBJECT } from './readAnnotations';
import { setAnnotationsDeleted } from './setAnnotationsDeleted';
import { SUBTYPES } from './subtypes';

const LINE_END_NONE = 0;
const LINE_END_OPEN_ARROW = 4;
const NOTE_SIZE = 20;

/** What an annotation has when nothing is written in it. */
const EMPTY_PROPERTIES: AnnotationProperties = {
  lineWidth: 1,
  opacity: 1,
  paths: [],
  rectangle: [0, 0, 0, 0],
  richText: '',
  text: '',
};

export async function addAnnotation(
  engine: Engine,
  pageId: PageId,
  newAnnotation: NewAnnotation,
): Promise<AnnotationId> {
  const { document, pdfium } = engine;
  const { type } = newAnnotation;

  const { matrix } = document.getPageGeometry(pageId);
  const picture =
    type === 'signature'
      ? createPicture(
          engine,
          new Uint8Array(await newAnnotation.picture.arrayBuffer()),
          matrix,
          newAnnotation.box,
        )
      : undefined;
  const annotation = pdfium.EPDFPage_CreateAnnotRaw(
    document.handle,
    pageId,
    SUBTYPES[type],
    0,
  );

  if (!annotation) {
    throw new Error('The annotation could not be added.');
  }
  const id = pdfium.EPDFAnnot_GetObjectNumber(annotation);

  try {
    writeAnnotationProperties(
      pdfium,
      annotation,
      { ...EMPTY_PROPERTIES, ...getProperties(newAnnotation, matrix) },
      EMPTY_PROPERTIES,
    );
    const now = formatPDFDate(new Date());
    writeAnnotationText(pdfium, annotation, 'CreationDate', now);
    writeAnnotationText(pdfium, annotation, 'NM', crypto.randomUUID());
    pdfium.FPDFAnnot_SetFlags(
      annotation,
      type === 'note' ? FLAG_PRINT | FLAG_NO_ZOOM | FLAG_NO_ROTATE : FLAG_PRINT,
    );

    if (type === 'arrow') {
      pdfium.EPDFAnnot_SetLineEndings(
        annotation,
        LINE_END_NONE,
        LINE_END_OPEN_ARROW,
      );
    } else if (type === 'note') {
      pdfium.withMemory((allocator) =>
        pdfium.EPDFAnnot_SetName(annotation, allocator.utf8('Note')),
      );
    }
    keepAppearance(engine, annotation);

    if (picture) {
      writeAnnotationText(pdfium, annotation, 'Subj', SIGNATURE_SUBJECT);
      pdfium.FPDFAnnot_AppendObject(annotation, picture);
    } else {
      pdfium.EPDFAnnot_GenerateAppearance(annotation);
    }
  } finally {
    pdfium.FPDFPage_CloseAnnot(annotation);
  }

  document.journal.apply({
    pages: [pageId],
    redo: () => setAnnotationsDeleted(engine, pageId, [id], false),
    undo: () => setAnnotationsDeleted(engine, pageId, [id], true),
  });
  return id;
}

/** Fills the box, upright on the page as it is shown. */
function createPicture(
  { document, pdfium }: Engine,
  data: Uint8Array,
  matrix: Matrix,
  box: Box,
): PageObjectHandle {
  const isPng = data[0] === 0x89;
  const isJpeg = data[0] === 0xff && data[1] === 0xd8;
  const picture = pdfium.FPDFPageObj_NewImageObj(document.handle);
  const [topLeft, , bottomRight, bottomLeft] = getFrameCorners({
    ...box,
    angle: 0,
  }).map((corner) => transformPoint(invert(matrix), corner));

  const isRead = pdfium.withMemory((allocator) => {
    const setData = isPng
      ? pdfium.EPDFImageObj_SetPng
      : pdfium.EPDFImageObj_SetJpeg;

    // PDFium puts the picture on the square from 0, 0 to 1, 1
    pdfium.FPDFPageObj_SetMatrix(
      picture,
      allocator.floats([
        bottomRight.x - bottomLeft.x,
        bottomRight.y - bottomLeft.y,
        topLeft.x - bottomLeft.x,
        topLeft.y - bottomLeft.y,
        bottomLeft.x,
        bottomLeft.y,
      ]),
    );
    return (
      (isPng || isJpeg) &&
      setData(0, 0, picture, allocator.bytes(data), data.length)
    );
  });

  if (!isRead) {
    pdfium.FPDFPageObj_Destroy(picture);
    throw new Error('This picture is not a PNG nor a JPEG, or is damaged.');
  }
  return picture;
}

function getProperties(
  annotation: NewAnnotation,
  matrix: Matrix,
): Partial<AnnotationProperties> {
  const toPage = invert(matrix);
  const toPath = (points: Point[]) =>
    points.map((point) => transformPoint(toPage, point));
  const fromPaths = (paths: Point[][]) => {
    const { height, width, x, y } = getPointsBox(paths.flat());
    const rectangle: AnnotationProperties['rectangle'] = [
      x,
      y + height,
      x + width,
      y,
    ];
    return { paths, rectangle };
  };

  switch (annotation.type) {
    case 'arrow':
    case 'line': {
      const { color, from, lineWidth, opacity = 1, to } = annotation;
      return { color, lineWidth, opacity, ...fromPaths([toPath([from, to])]) };
    }
    case 'highlight':
    case 'strikeout':
    case 'underline':
      return {
        color: annotation.color,
        ...fromPaths(
          annotation.frames.map((frame) => {
            const [topLeft, topRight, bottomRight, bottomLeft] =
              getFrameCorners(frame);
            // The order that all the apps write, whatever the standard says
            return toPath([topLeft, topRight, bottomLeft, bottomRight]);
          }),
        ),
      };
    case 'ink': {
      const { color, lineWidth, opacity = 1, paths } = annotation;
      return { color, lineWidth, opacity, ...fromPaths(paths.map(toPath)) };
    }
    case 'note': {
      const { color, point, text } = annotation;
      const box = { ...point, height: NOTE_SIZE, width: NOTE_SIZE };
      return { color, rectangle: getRectangle(matrix, box, true), text };
    }
    case 'signature':
      return { rectangle: getRectangle(matrix, annotation.box) };
    default: {
      const { box, color, fillColor, lineWidth, opacity = 1 } = annotation;
      return {
        color,
        fillColor,
        lineWidth,
        opacity,
        rectangle: getRectangle(matrix, box),
      };
    }
  }
}
