import { type TextStyle } from '../types/Text';
import { showMessage } from './messages';
import { type PDFApp } from './PDFApp';
import { editSelectedText, select } from './selectionActions';
import { finishTyping, moveCaret, updateTyping } from './typingActions';

/** Of the text being edited or selected, otherwise of the next one that is added. */
export async function changeTextStyle(
  app: PDFApp,
  style: Partial<TextStyle>,
): Promise<void> {
  const { getState, setState, typingField } = app;
  const { selection, textLook, typing } = getState();

  if (typing ? typing.isNew : !textLook) {
    setState(({ styles }) => ({
      hasTextStyle: true,
      styles: { ...styles, text: { ...styles.text, ...style } },
    }));
  }
  if (typing) {
    await updateTyping(app, { style });
    typingField.current?.focus({ preventScroll: true });

    if (typing.start !== typing.end) {
      moveCaret(app, typing.end);
      showMessage(app, 'The style is the one of the whole text.');
    }
  } else if (selection && textLook) {
    if (await editSelectedText(app, { isAlone: true })) {
      await updateTyping(app, { style });
      await finishTyping(app);
      select(app, selection);
    }
  }
}
