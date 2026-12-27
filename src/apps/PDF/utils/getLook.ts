import {
  type DrawingTool,
  type MarkTool,
  type PageContent,
  type PDFState,
  type Selection,
} from '../store/PDFApp';
import { isDrawingTool, isMarkTool } from '../store/toolActions';
import { type Annotation } from '../types/Annotation';
import { getSelectedItems } from './selection';

export type LookTool = 'note' | DrawingTool | MarkTool;

/** Of the annotations whose look is shown, otherwise of the next one. */
export function getLookColor(state: PDFState): string {
  const { contents, selection, styles } = state;
  const annotation = getStyledAnnotations({
    content: selection && contents[selection.pageId],
    selection,
  }).at(0);
  const tool = getLookTool(state);

  if (annotation) {
    return annotation.color;
  }
  if (tool === 'note') {
    return styles.note;
  }
  return isMarkTool(tool) ? styles.marks[tool] : styles.drawing.color;
}

/** The one whose next look is shown. */
export function getLookTool({ styles, tool }: PDFState): LookTool {
  return tool === 'note' || isMarkTool(tool) || isDrawingTool(tool)
    ? tool
    : (styles.shape ?? 'rectangle');
}

/** The selected ones, when their look can be changed. */
export function getStyledAnnotations({
  content,
  selection,
}: {
  content: PageContent | undefined;
  selection: Selection | undefined;
}): Annotation[] {
  const annotations = getSelectedItems(content, selection).flatMap((item) =>
    item.type === 'annotations' ? [item.annotation] : [],
  );

  return annotations.every(
    ({ isLocked, type }) =>
      !isLocked && type !== 'other' && type !== 'signature',
  )
    ? annotations
    : [];
}
