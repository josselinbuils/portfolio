import { type FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';

import { getFrameBox } from '../../../engine/core/geometry';
import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import {
  editSelectedText,
  getSelectedLines,
  updateTextLook,
} from '../../../store/selectionActions';
import {
  finishTyping,
  followCaret,
  moveCaret,
  typeText,
} from '../../../store/typingActions';
import { type Layout } from '../helpers/getLayout';
import { getMovedOffset } from '../helpers/getMovedOffset';
import classes from '../Viewer.module.css';

export type TypingFieldProps = { layout: Layout };

/**
 * Receives the keys, with the input methods and the dead keys, for the text
 * that is selected or edited. It is where the text is, for what the browser
 * opens near it.
 */
export const TypingField: FunctionComponent<TypingFieldProps> = ({
  layout,
}) => {
  const app = usePDFApp();
  const line = usePDFState((state) => state.typing?.edit.lines[0]);
  const selectedLine = usePDFState((state) =>
    getSelectedLines({ getState: () => state }).at(0),
  );
  const pageId = usePDFState(
    ({ selection, typing }) => typing?.pageId ?? selection?.pageId,
  );
  /** The text can still change. */
  const isBusy = usePDFState(({ move, typing }) => Boolean(move ?? typing));
  const version = usePDFState(
    ({ contents, selection }) =>
      selection && contents[selection.pageId]?.version,
  );
  const shownLine = line ?? selectedLine;
  const index = layout.pages.findIndex(({ id }) => id === pageId);

  useEffect(() => {
    const handleSelectionChange = () => followCaret(app);

    document.addEventListener('selectionchange', handleSelectionChange);
    return () =>
      document.removeEventListener('selectionchange', handleSelectionChange);
  }, [app]);

  useEffect(() => {
    if (!isBusy) {
      void updateTextLook(app);
    }
  }, [app, isBusy, version]);

  function getPosition() {
    if (!shownLine || index === -1) {
      // In the window all the same, or the browser would scroll to it
      return { left: '50%', position: 'sticky' as const, top: '50%' };
    }
    const { height, x, y } = getFrameBox(shownLine);
    const { boxes, scale } = layout;

    return {
      left: boxes[index].x + x * scale,
      top: boxes[index].y + (y + height / 2) * scale,
    };
  }

  return (
    <textarea
      aria-label="Text of the line"
      autoComplete="off"
      autoCorrect="off"
      className={classes.typingField}
      enterkeyhint="done"
      onInput={({ isComposing }) => {
        if (app.getState().typing) {
          void typeText(app);
        } else if (!app.typingStart.current) {
          void editSelectedText(app, { isComposing, isTyped: true });
        }
      }}
      onKeyDown={(event) => {
        const { typing } = app.getState();
        const offset =
          typing?.edit.isWrapped === undefined || event.isComposing
            ? undefined
            : getMovedOffset(typing.edit.lines, typing.end, event);

        if (typing && offset !== undefined) {
          event.preventDefault();
          moveCaret(app, offset, event.shiftKey ? typing.start : offset);
          return;
        }
        const isOver =
          event.key === 'Enter'
            ? !(event.shiftKey && typing?.edit.canBreak)
            : event.key === 'Tab' && typing;

        if (!isOver || event.isComposing) {
          return;
        }
        event.preventDefault();

        if (typing) {
          event.stopPropagation();
          void finishTyping(app);
        }
      }}
      ref={app.typingField}
      spellcheck={false}
      style={getPosition()}
      tabIndex={-1}
    />
  );
};
