import { type Box, type Frame, type Point } from './Geometry';
import { type PageId } from './Page';

export type Annotation = {
  author: string;
  box: Box;
  color: string;
  /** Without one, the inside is empty. */
  fillColor?: string;
  id: AnnotationId;
  /** It can only be read. */
  isLocked: boolean;
  lineWidth: number;
  /** From 0 to 1. */
  opacity: number;
  pageId: PageId;
  /** Text of the note, that any kind of annotation can have. */
  text: string;
  type: AnnotationType;
};

/** What is left out does not change. */
export type AnnotationChanges = Partial<
  Pick<
    Annotation,
    'box' | 'color' | 'fillColor' | 'lineWidth' | 'opacity' | 'text'
  >
>;

export type AnnotationId = number;

/** `other` is shown, moved and deleted, but the app does not create it. */
export type AnnotationType = NewAnnotation['type'] | 'other';

export type NewAnnotation =
  | {
      box: Box;
      color: string;
      fillColor?: string;
      lineWidth: number;
      opacity?: number;
      type: 'ellipse' | 'rectangle';
    }
  | {
      box: Box;
      /** PNG or JPEG. */
      picture: Blob;
      type: 'signature';
    }
  | {
      color: string;
      /** One for each line of text. */
      frames: Frame[];
      type: 'highlight' | 'strikeout' | 'underline';
    }
  | {
      color: string;
      from: Point;
      lineWidth: number;
      opacity?: number;
      to: Point;
      type: 'arrow' | 'line';
    }
  | {
      color: string;
      lineWidth: number;
      opacity?: number;
      /** One for each stroke of the pen. */
      paths: Point[][];
      type: 'ink';
    }
  | { color: string; point: Point; text: string; type: 'note' };
