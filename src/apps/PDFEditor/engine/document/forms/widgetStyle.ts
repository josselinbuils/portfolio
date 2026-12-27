import { type AnnotationHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { writeAnnotationText } from '../annotations/annotationProperties';
import { getDefaultAppearance } from './defaultAppearance';

/** What a place of a field looks like, whatever it holds. */
export type WidgetStyle = {
  alignment: number;
  /** Without one, there is nothing behind the field. */
  backgroundColor?: number[];
  borderColor?: number[];
  borderStyle: number;
  borderWidth: number;
  /** The sign that checks a box, as a letter of the font of the signs. */
  caption: string;
  /** Operators that give the font, its size and its color. */
  defaultAppearance?: string;
  flags: number;
  /** In degrees, counterclockwise. */
  rotation: number;
};

/** Of the new fields. */
export const BORDER_COLOR = [128, 128, 128];

const CAPTION = 0;
const COLOR_BACKGROUND = 1;
const COLOR_BORDER = 0;
const FLOAT_SIZE = 4;

/** Without a border, whatever the width that the file gives. */
export function hasBorder(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): boolean {
  return (
    readColor(pdfium, annotation, COLOR_BORDER) !== undefined &&
    readBorder(pdfium, annotation).width > 0
  );
}

export function readWidgetStyle(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): WidgetStyle {
  const { style, width } = readBorder(pdfium, annotation);

  return {
    alignment: pdfium.EPDFAnnot_GetTextAlignment(annotation),
    backgroundColor: readColor(pdfium, annotation, COLOR_BACKGROUND),
    borderColor: readColor(pdfium, annotation, COLOR_BORDER),
    borderStyle: style,
    borderWidth: width,
    caption: pdfium.readText('utf-16le', (buffer, size) =>
      pdfium.EPDFAnnot_GetMKText(annotation, CAPTION, buffer, size),
    ),
    defaultAppearance: getDefaultAppearance(pdfium, annotation),
    flags: pdfium.FPDFAnnot_GetFlags(annotation),
    rotation: pdfium.EPDFAnnot_GetMKRotation(annotation),
  };
}

/** In an annotation that has no style yet. */
export function writeWidgetStyle(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  style: WidgetStyle,
): void {
  const { caption, defaultAppearance } = style;

  if (defaultAppearance) {
    writeAnnotationText(pdfium, annotation, 'DA', defaultAppearance);
  }

  for (const [type, color] of [
    [COLOR_BACKGROUND, style.backgroundColor],
    [COLOR_BORDER, style.borderColor],
  ] as const) {
    if (color) {
      const [red, green, blue] = color;
      pdfium.EPDFAnnot_SetMKColor(annotation, type, red, green, blue);
    }
  }
  if (caption) {
    pdfium.withMemory((allocator) =>
      pdfium.EPDFAnnot_SetMKText(annotation, CAPTION, allocator.utf16(caption)),
    );
  }
  pdfium.EPDFAnnot_SetBorderStyle(
    annotation,
    style.borderStyle,
    style.borderWidth,
  );
  pdfium.FPDFAnnot_SetFlags(annotation, style.flags);
  pdfium.EPDFAnnot_SetMKRotation(annotation, style.rotation);
  pdfium.EPDFAnnot_SetTextAlignment(annotation, style.alignment);
}

function readBorder(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): { style: number; width: number } {
  return pdfium.withMemory((allocator) => {
    const width = allocator.empty(FLOAT_SIZE);
    const style = pdfium.EPDFAnnot_GetBorderStyle(annotation, width);

    return { style, width: pdfium.readFloats(width, 1)[0] };
  });
}

function readColor(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  type: number,
): number[] | undefined {
  return pdfium.withMemory((allocator) => {
    const channels = allocator.empty(3 * FLOAT_SIZE);

    return pdfium.EPDFAnnot_GetMKColor(
      annotation,
      type,
      channels,
      channels + FLOAT_SIZE,
      channels + 2 * FLOAT_SIZE,
    )
      ? pdfium.readInts(channels, 3)
      : undefined;
  });
}
