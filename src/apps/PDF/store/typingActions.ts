import { type Point } from '../types/Geometry';
import { type PageId } from '../types/Page';
import { type ObjectId } from '../types/PageObject';
import { type TextEdit, type TextLine, type TextStyle } from '../types/Text';
import {
  getCaretFrame,
  getLineRange,
  getLinesText,
  getNearestOffset,
  getText,
  toTextPlace,
} from '../utils/textPlaces';
import { waitForContent } from './contentActions';
import { finishFieldTyping } from './fieldActions';
import { removeBreaks } from './helpers/removeBreaks';
import { repeatTyping } from './helpers/repeatTyping';
import { TypingHistory, type TypingState } from './helpers/TypingHistory';
import { attempt, checkPermission, showError } from './messages';
import { type PDFApp, type TextTyping } from './PDFApp';

export type TypingStart = {
  /** Without the rest of its paragraph. */
  isAlone?: boolean;
  /** An input method is still writing in the field. */
  isComposing?: boolean;
  /** The field already has the new text. */
  isTyped?: boolean;
  /** Where to put the caret, at the end of the line by default. */
  point?: Point;
};

type OpenedText = Pick<TextTyping, 'edit' | 'isNew' | 'pageId'> & {
  /** Of the caret. */
  offset: number;
  /** Text of the line that was selected. The field has it with what was typed since then. */
  selectedText?: string;
};

type TypingChanges = {
  isWrapped?: boolean;
  style?: Partial<TextStyle>;
  text?: string;
};

/** Gives up what was typed. */
export async function cancelTyping(app: PDFApp): Promise<void> {
  const hasChanged = app.getState().typing?.hasChanged;

  await finishTyping(app);

  if (hasChanged) {
    await attempt(app, async () => app.engine.undo());
  }
}

/** Starts a new text at a point. */
export async function createText(
  app: PDFApp,
  pageId: PageId,
  point: Point,
): Promise<void> {
  await openText(app, async () => {
    const { text: style } = app.getState().styles;
    const edit = await app.engine.startNewText(
      pageId,
      // The middle of the text is under the pointer
      { x: point.x, y: point.y - style.size / 2 },
      style,
      { canPush: canPush(app, pageId) },
    );
    app.setState({ tool: 'select' });
    return { edit, isNew: true, offset: 0, pageId };
  });
}

export async function finishTyping(app: PDFApp): Promise<void> {
  await finishFieldTyping(app);
  const { selection, typing } = app.getState();

  if (typing) {
    const { notice } = typing.edit;

    app.setState({
      message: notice ? { isError: false, text: notice } : undefined,
      typing: undefined,
    });
    // Otherwise the field keeps the keys of a new text, which is not selected
    if (!selection && document.activeElement === app.typingField.current) {
      app.viewer.current?.focus();
    }
    await attempt(app, async () => app.engine.finishTextEdit());
  }
}

/** Takes the caret of the field to the letters. */
export function followCaret({ getState, setState, typingField }: PDFApp): void {
  const { typing } = getState();
  const field = typingField.current;

  if (typing && field && field.value === getLinesText(typing.edit.lines)) {
    const range = getRange(field);

    if (range.start !== typing.start || range.end !== typing.end) {
      setState({ typing: { ...typing, ...range } });
    }
  }
}

/** Puts the caret after a number of characters, or selects the ones up to `start`. */
export function moveCaret(
  { getState, setState, typingField }: PDFApp,
  end: number,
  start = end,
): void {
  const { typing } = getState();

  if (!typing) {
    return;
  }
  typingField.current?.focus({ preventScroll: true });
  typingField.current?.setSelectionRange(
    Math.min(start, end),
    Math.max(start, end),
    end < start ? 'backward' : 'forward',
  );
  setState({ typing: { ...typing, end, start } });
}

/** Goes to another state of the text being edited. Returns whether there is one. */
export async function moveInTyping(
  app: PDFApp,
  direction: 'redo' | 'undo',
): Promise<boolean> {
  const { getState, typingField } = app;
  const state = getState().typing?.history.move(direction);
  const field = typingField.current;

  if (!state || !field) {
    return false;
  }
  field.value = state.text;
  moveCaret(app, state.end, state.start);
  await sendTyping(app, { style: state.style, text: state.text });
  return true;
}

/** Whether the words of a paragraph go from a line to the next, in this text and the next ones. */
export async function setWrapping(
  app: PDFApp,
  isWrapping: boolean,
): Promise<void> {
  app.setState({ isWrapping });
  app.typingField.current?.focus({ preventScroll: true });
  await updateTyping(app, { isWrapped: isWrapping });
}

export async function startTyping(
  app: PDFApp,
  pageId: PageId,
  objectId: ObjectId,
  { isAlone, isComposing, isTyped = false, point }: TypingStart = {},
): Promise<void> {
  const field = app.typingField.current;
  // Changing the field before would stop the input method
  const composition =
    isComposing &&
    new Promise((resolve) => {
      field?.addEventListener('compositionend', resolve, { once: true });
    });

  await openText(
    app,
    async () => {
      await waitForContent(app, pageId);
      const line = getLine(app, pageId, objectId);

      if (!line) {
        return undefined;
      }
      const edit = await app.engine.startTextEdit(pageId, line.id, {
        canPush: canPush(app, pageId),
        isAlone,
        isWrapped: app.getState().isWrapping,
      });
      const { lines } = edit;
      const isParagraph = edit.isWrapped !== undefined;
      const lineIndex = lines.findIndex(({ id }) => id === line.id);

      if (isParagraph) {
        await composition;
      }
      return {
        edit,
        isNew: false,
        offset: point
          ? getNearestOffset(lines, point)
          : isParagraph
            ? getLineRange(lines, lineIndex).end
            : getLinesText(lines).length,
        pageId,
        selectedText: isParagraph ? getText(line) : undefined,
      };
    },
    isTyped,
  );
}

/** Sends what is typed in the field. */
export async function typeText(app: PDFApp): Promise<void> {
  const { typing } = app.getState();
  const field = app.typingField.current;

  if (typing && field) {
    if (!typing.edit.canBreak) {
      removeBreaks(field);
    }
    await updateTyping(app, { text: field.value });
  }
}

/** Changes the text or its look while it is typed. */
export async function updateTyping(
  app: PDFApp,
  changes: TypingChanges,
): Promise<void> {
  const { typingField } = app;
  const range = typingField.current && getRange(typingField.current);
  const edit = await sendTyping(app, changes);

  if (edit && range) {
    app.getState().typing?.history.add(toTypingState(edit, range));
  }
}

/** The areas to remove would no longer be on their text. */
function canPush({ getState }: PDFApp, pageId: PageId): boolean {
  return !getState().redactions.some((area) => area.pageId === pageId);
}

/** Of a text, for the current version of its page. */
function getLine(
  { getState }: PDFApp,
  pageId: PageId,
  objectId: ObjectId,
): TextLine | undefined {
  const content = getState().contents[pageId];
  const object = content?.objects.find(({ id }) => id === objectId);

  return object?.type === 'text'
    ? content?.lines.find(({ id }) => id === object.lineIds[0])
    : undefined;
}

function getRange({
  selectionDirection,
  selectionEnd,
  selectionStart,
}: HTMLTextAreaElement): { end: number; start: number } {
  return selectionDirection === 'backward'
    ? { end: selectionStart, start: selectionEnd }
    : { end: selectionEnd, start: selectionStart };
}

/** The keys typed until the text is there are put at its caret. */
async function openText(
  app: PDFApp,
  open: () => Promise<OpenedText | undefined>,
  isTyped = false,
): Promise<void> {
  const { typingField, typingStart } = app;
  const id = {};
  const isLast = () => typingStart.current === id;

  await attempt(app, async () => {
    checkPermission(app, 'canEdit');
    typingStart.current = id;
    const field = typingField.current;
    // At once, as phones only open their keyboard during a touch
    field?.focus({ preventScroll: true });

    if (field && !isTyped) {
      field.value = '';
    }
    try {
      const opened = await open();

      // Another text was started in the meantime
      if (!opened || !isLast()) {
        return;
      }
      const { edit, offset, selectedText } = opened;
      const text = getLinesText(edit.lines);
      show(app, opened);

      if (field && !isTyped) {
        const keys = field.value;
        field.value = text.slice(0, offset) + keys + text.slice(offset);
        moveCaret(app, offset + keys.length);
      } else if (field && selectedText !== undefined) {
        const { lineIndex } = toTextPlace(edit.lines, offset);
        const typed = repeatTyping(
          text,
          getLineRange(edit.lines, lineIndex),
          selectedText,
          field.value,
        );
        field.value = typed.text;
        moveCaret(app, typed.offset);
      }
      showCaret(app);

      if (field && field.value !== text) {
        await typeText(app);
      }
    } finally {
      if (isLast()) {
        typingStart.current = undefined;
      }
    }
  });
}

/** Gives the new state of the text, unless the change is refused. */
async function sendTyping(
  app: PDFApp,
  changes: TypingChanges,
): Promise<TextEdit | undefined> {
  const { getState, setState, typingField } = app;
  const { typing } = getState();
  const field = typingField.current;

  if (!typing || !field) {
    return undefined;
  }
  try {
    const edit = await app.engine.updateTextEdit(changes);
    const current = getState().typing;

    if (current) {
      setState({
        typing: {
          ...current,
          edit,
          hasChanged: true,
          ...getRange(field),
        },
      });
      showCaret(app);
    }
    return edit;
  } catch (error) {
    const current = getState().typing;

    if (current) {
      field.value = getLinesText(current.edit.lines);
      moveCaret(app, current.end, current.start);
    }
    showError(app, error);
    return undefined;
  }
}

function show(
  { setState }: PDFApp,
  { edit, isNew, offset, pageId }: OpenedText,
): void {
  const range = { end: offset, start: offset };

  setState({
    message: undefined,
    typing: {
      ...range,
      edit,
      hasChanged: false,
      history: new TypingHistory(toTypingState(edit, range)),
      isNew,
      pageId,
    },
  });
}

function showCaret({ getState, setState }: PDFApp): void {
  const { typing } = getState();

  if (typing) {
    setState({
      scrollRequest: {
        box: getCaretFrame(typing.edit.lines, typing.end),
        pageId: typing.pageId,
      },
    });
  }
}

function toTypingState(
  { lines, style }: TextEdit,
  range: Pick<TypingState, 'end' | 'start'>,
): TypingState {
  return { ...range, style, text: getLinesText(lines) };
}
