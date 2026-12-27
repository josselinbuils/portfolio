import { type FunctionComponent } from 'preact';

import { usePDFState } from '../../../../../store/PDFApp';
import { type PageId } from '../../../../../types/Page';
import { mergeFrames } from '../../../../../utils/frames';
import {
  getCaretFrame,
  getLinesText,
  getRangeFrames,
  toTextPlace,
} from '../../../../../utils/textPlaces';
import { getFrameStyle } from '../helpers/getFrameStyle';
import classes from '../Page.module.css';

export type TypingLayerProps = { pageId: PageId };

/** The caret and the letters selected in the text being edited. */
export const TypingLayer: FunctionComponent<TypingLayerProps> = ({
  pageId,
}) => {
  const typing = usePDFState((state) =>
    state.typing?.pageId === pageId ? state.typing : undefined,
  );

  if (!typing) {
    return null;
  }
  const {
    edit: { lines, style },
    end,
    start,
  } = typing;
  const { height, width, ...caretStyle } = getFrameStyle(
    getCaretFrame(lines, end),
  );

  return (
    <>
      <div
        className={classes.typedLine}
        style={getFrameStyle(mergeFrames(lines))}
      />
      {start === end ? (
        <div
          className={classes.caret}
          // Blinks again from the start at each move
          key={`${end} ${getLinesText(lines).length}`}
          style={{ ...caretStyle, background: style.color, height }}
        />
      ) : (
        getRangeFrames(
          lines,
          toTextPlace(lines, start),
          toTextPlace(lines, end),
        ).map((frame) => (
          <div
            className={classes.typedSelection}
            key={`${frame.x} ${frame.y}`}
            style={getFrameStyle(frame)}
          />
        ))
      )}
    </>
  );
};
