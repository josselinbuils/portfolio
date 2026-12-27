import { type Point } from '../../../types/Geometry';
import { type AnnotationHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { formatPDFDate } from '../formatPDFDate';
import { readRectangle, type Rectangle } from './readAnnotationBox';
import { getPointsKey } from './subtypes';

/** What the app changes in an annotation, in the space of the page. */
export type AnnotationProperties = {
  color?: string;
  /** Without one, the inside is empty. */
  fillColor?: string;
  lineWidth: number;
  /** From 0 to 1. */
  opacity: number;
  /**
   * The strokes of the pen, the ends of a line, or the corners of each piece of
   * text, in the order of the file.
   */
  paths: Point[][];
  rectangle: Rectangle;
  /** The same text with its styles, written by other apps. */
  richText: string;
  text: string;
};

const COLOR_LINE = 0;
const COLOR_FILL = 1;
const STYLE_SOLID = 1;
const FLOAT_SIZE = 4;
const POINT_SIZE = 2 * FLOAT_SIZE;

export function readAnnotationProperties(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): AnnotationProperties {
  return {
    color: readColor(pdfium, annotation, COLOR_LINE),
    fillColor: readColor(pdfium, annotation, COLOR_FILL),
    lineWidth: pdfium.withMemory((allocator) => {
      const width = allocator.empty(FLOAT_SIZE);
      pdfium.EPDFAnnot_GetBorderStyle(annotation, width);
      return pdfium.readFloats(width, 1)[0];
    }),
    opacity: pdfium.withMemory((allocator) => {
      const opacity = allocator.empty(FLOAT_SIZE);
      pdfium.EPDFAnnot_GetOpacity(annotation, opacity);
      return pdfium.readFloats(opacity, 1)[0];
    }),
    paths: readPaths(pdfium, annotation),
    rectangle: readRectangle(pdfium, annotation),
    richText: readAnnotationText(pdfium, annotation, 'RC'),
    text: readAnnotationText(pdfium, annotation, 'Contents'),
  };
}

export function readAnnotationText(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  key: string,
): string {
  return pdfium.withMemory((allocator) => {
    const keyPointer = allocator.utf8(key);
    return pdfium.readText('utf-16le', (buffer, size) =>
      pdfium.FPDFAnnot_GetStringValue(annotation, keyPointer, buffer, size),
    );
  });
}

/** Without what is drawn. Only writes what is not the same as in `previous`. */
export function writeAnnotationProperties(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  properties: AnnotationProperties,
  previous?: AnnotationProperties,
): void {
  const {
    color,
    fillColor,
    lineWidth,
    opacity,
    paths,
    rectangle,
    richText,
    text,
  } = properties;

  if (color !== previous?.color) {
    writeColor(pdfium, annotation, COLOR_LINE, color);
  }
  if (fillColor !== previous?.fillColor) {
    writeColor(pdfium, annotation, COLOR_FILL, fillColor);
  }
  if (lineWidth !== previous?.lineWidth) {
    pdfium.EPDFAnnot_SetBorderStyle(annotation, STYLE_SOLID, lineWidth);
  }
  if (opacity !== previous?.opacity) {
    pdfium.EPDFAnnot_SetOpacity(annotation, opacity);
  }
  if (paths !== previous?.paths) {
    writePaths(pdfium, annotation, paths);
  }
  if (text !== previous?.text) {
    writeAnnotationText(pdfium, annotation, 'Contents', text);
  }
  if (richText !== previous?.richText) {
    writeAnnotationText(pdfium, annotation, 'RC', richText);
  }
  writeAnnotationText(pdfium, annotation, 'M', formatPDFDate(new Date()));

  pdfium.withMemory((allocator) =>
    pdfium.EPDFAnnot_SetRect(annotation, allocator.floats(rectangle)),
  );
}

/** Removes it when it is empty. */
export function writeAnnotationText(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  key: string,
  text: string,
): void {
  pdfium.withMemory((allocator) => {
    const keyPointer = allocator.utf8(key);

    if (text) {
      pdfium.FPDFAnnot_SetStringValue(
        annotation,
        keyPointer,
        allocator.utf16(text),
      );
    } else {
      pdfium.EPDFAnnot_RemoveKey(annotation, keyPointer);
    }
  });
}

function readColor(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  type: number,
): string | undefined {
  return pdfium.withMemory((allocator) => {
    const key = allocator.utf8(type === COLOR_LINE ? 'C' : 'IC');
    const channels = allocator.empty(3 * FLOAT_SIZE);

    if (
      !pdfium.FPDFAnnot_HasKey(annotation, key) ||
      !pdfium.EPDFAnnot_GetColor(
        annotation,
        type,
        channels,
        channels + FLOAT_SIZE,
        channels + 2 * FLOAT_SIZE,
      )
    ) {
      return undefined;
    }
    return `#${pdfium
      .readInts(channels, 3)
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')}`;
  });
}

function readPaths(pdfium: Pdfium, annotation: AnnotationHandle): Point[][] {
  const readPoints = (count: number, read: (buffer: number) => void): Point[] =>
    pdfium.withMemory((allocator) => {
      const buffer = allocator.empty(count * POINT_SIZE);
      read(buffer);
      const values = pdfium.readFloats(buffer, count * 2);

      return Array.from({ length: count }, (_, index) => ({
        x: values[index * 2],
        y: values[index * 2 + 1],
      }));
    });

  switch (getPointsKey(pdfium.FPDFAnnot_GetSubtype(annotation))) {
    case 'InkList':
      return Array.from(
        { length: pdfium.FPDFAnnot_GetInkListCount(annotation) },
        (_, index) => {
          const count = pdfium.FPDFAnnot_GetInkListPath(
            annotation,
            index,
            0,
            0,
          );
          return readPoints(count, (buffer) =>
            pdfium.FPDFAnnot_GetInkListPath(annotation, index, buffer, count),
          );
        },
      );
    case 'L':
      return [
        readPoints(2, (buffer) =>
          pdfium.FPDFAnnot_GetLine(annotation, buffer, buffer + POINT_SIZE),
        ),
      ];
    case 'QuadPoints':
      return Array.from(
        { length: pdfium.FPDFAnnot_CountAttachmentPoints(annotation) },
        (_, index) =>
          readPoints(4, (buffer) =>
            pdfium.FPDFAnnot_GetAttachmentPoints(annotation, index, buffer),
          ),
      );
    case 'Vertices': {
      const count = pdfium.FPDFAnnot_GetVertices(annotation, 0, 0);
      return [
        readPoints(count, (buffer) =>
          pdfium.FPDFAnnot_GetVertices(annotation, buffer, count),
        ),
      ];
    }
    default:
      return [];
  }
}

function writeColor(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  type: number,
  color?: string,
): void {
  if (color) {
    const value = Number.parseInt(color.slice(1), 16);

    pdfium.EPDFAnnot_SetColor(
      annotation,
      type,
      value >> 16,
      (value >> 8) & 0xff,
      value & 0xff,
    );
  } else {
    pdfium.EPDFAnnot_ClearColor(annotation, type);
  }
}

function writePaths(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  paths: Point[][],
): void {
  const key = getPointsKey(pdfium.FPDFAnnot_GetSubtype(annotation));

  if (key === 'InkList') {
    pdfium.FPDFAnnot_RemoveInkList(annotation);
  }
  paths.forEach((path, index) => {
    pdfium.withMemory((allocator) => {
      const points = allocator.floats(path.flatMap(({ x, y }) => [x, y]));

      if (key === 'InkList') {
        pdfium.FPDFAnnot_AddInkStroke(annotation, points, path.length);
      } else if (key === 'L') {
        pdfium.EPDFAnnot_SetLine(annotation, points, points + POINT_SIZE);
      } else if (key === 'Vertices') {
        pdfium.EPDFAnnot_SetVertices(annotation, points, path.length);
      } else if (index < pdfium.FPDFAnnot_CountAttachmentPoints(annotation)) {
        pdfium.FPDFAnnot_SetAttachmentPoints(annotation, index, points);
      } else {
        pdfium.FPDFAnnot_AppendAttachmentPoints(annotation, points);
      }
    });
  });
}
