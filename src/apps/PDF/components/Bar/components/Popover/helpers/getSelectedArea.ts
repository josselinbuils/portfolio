import { getFrameBox } from '../../../../../engine/core/geometry';
import { type PDFApp } from '../../../../../store/PDFApp';
import { getSelection } from '../../../../../store/selectionActions';
import { mergeFrames } from '../../../../../utils/frames';
import { PAGE_ATTRIBUTE } from '../../../../../utils/nativeSelection';
import { getSelectionFrame } from '../../../../../utils/selection';
import { type Area } from './placePopover';

/** On the screen, of what is selected or typed. */
export function getSelectedArea(app: PDFApp): Area | undefined {
  const { scale, selection, typing } = app.getState();
  const frame = typing
    ? mergeFrames(typing.edit.lines)
    : getSelectionFrame(getSelection(app));
  const page = app.viewer.current?.element.querySelector(
    `[${PAGE_ATTRIBUTE}="${typing?.pageId ?? selection?.pageId}"]`,
  );

  if (!frame || !page) {
    return undefined;
  }
  const { left, top } = page.getBoundingClientRect();
  const { height, width, x, y } = getFrameBox(frame);

  return {
    height: height * scale,
    left: left + x * scale,
    top: top + y * scale,
    width: width * scale,
  };
}
