import { type NewAnnotation } from '../../../types/Annotation';

export const SUBTYPE_FREE_TEXT = 3;
export const SUBTYPE_LINE = 4;
export const SUBTYPE_LINK = 2;
export const SUBTYPE_POPUP = 16;
export const SUBTYPE_STAMP = 13;
export const SUBTYPE_WIDGET = 20;

/** The numbers that PDFium gives to the kinds of annotations. */
export const SUBTYPES: Record<NewAnnotation['type'], number> = {
  arrow: SUBTYPE_LINE,
  ellipse: 6,
  highlight: 9,
  ink: 15,
  line: SUBTYPE_LINE,
  note: 1,
  rectangle: 5,
  signature: SUBTYPE_STAMP,
  strikeout: 12,
  underline: 10,
};

/** Kinds that are drawn from their points, by what holds these points. */
const POINTS_KEYS: Partial<Record<number, PointsKey>> = {
  // Polygon, open polygon and squiggly line
  7: 'Vertices',
  8: 'Vertices',
  11: 'QuadPoints',
  [SUBTYPES.highlight]: 'QuadPoints',
  [SUBTYPES.ink]: 'InkList',
  [SUBTYPES.line]: 'L',
  [SUBTYPES.strikeout]: 'QuadPoints',
  [SUBTYPES.underline]: 'QuadPoints',
};

export type PointsKey = 'InkList' | 'L' | 'QuadPoints' | 'Vertices';

export function getPointsKey(subtype: number): PointsKey | undefined {
  return POINTS_KEYS[subtype];
}

export function isDrawnInRectangle(subtype: number): boolean {
  return subtype === SUBTYPES.ellipse || subtype === SUBTYPES.rectangle;
}

/** The links, the fields and the windows of the notes are shown in another way. */
export function isListed(subtype: number): boolean {
  return ![SUBTYPE_LINK, SUBTYPE_POPUP, SUBTYPE_WIDGET].includes(subtype);
}
