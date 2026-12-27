import { getFrameBox } from '../engine/core/geometry';
import { type Permissions } from '../types/Document';
import { getSelectedTexts } from '../utils/nativeSelection';
import { getRangeFrames } from '../utils/textPlaces';
import { attempt, checkPermission } from './messages';
import {
  addAnnotation,
  endNudge,
  markRedactions,
  undoRedactions,
} from './objectActions';
import { type MarkTool, type PDFApp, type Tool } from './PDFApp';
import { clearSelection } from './selectionActions';
import { cancelTyping, finishTyping, moveInTyping } from './typingActions';

const PERMISSIONS: Record<Exclude<Tool, 'select'>, keyof Permissions> = {
  arrow: 'canAnnotate',
  ellipse: 'canAnnotate',
  field: 'canEdit',
  highlight: 'canAnnotate',
  ink: 'canAnnotate',
  line: 'canAnnotate',
  note: 'canAnnotate',
  rectangle: 'canAnnotate',
  redact: 'canEdit',
  strikeout: 'canAnnotate',
  text: 'canEdit',
  underline: 'canAnnotate',
};

/** Goes back to the previous state, one thing at a time. */
export async function escape(app: PDFApp): Promise<void> {
  const { search, selection, tool, typing } = app.getState();
  const cancelGesture = app.gesture.current;

  if (cancelGesture) {
    setGesture(app);
    cancelGesture();
  } else if (typing) {
    await cancelTyping(app);
  } else if (tool !== 'select') {
    app.setState({ tool: 'select' });
  } else if (selection) {
    clearSelection(app);
  } else if (search) {
    app.setState({ search: undefined });
  } else {
    document.getSelection()?.empty();
    app.setState({ message: undefined });
  }
}

export function isMarkTool(tool: Tool): tool is MarkTool {
  return ['highlight', 'strikeout', 'underline'].includes(tool);
}

/** Marks the text selected with the browser. Returns whether there was some. */
export async function markText(
  app: PDFApp,
  tool: 'redact' | MarkTool,
): Promise<boolean> {
  const texts = getSelectedTexts(app);

  if (texts.length === 0) {
    return false;
  }
  document.getSelection()?.empty();

  for (const { from, lines, pageId, to } of texts) {
    const frames = getRangeFrames(lines, from, to);

    if (tool === 'redact') {
      markRedactions(app, pageId, frames.map(getFrameBox));
    } else if (frames.length > 0) {
      await addAnnotation(app, pageId, {
        color: app.getState().styles.marks[tool],
        frames,
        type: tool,
      });
    }
  }
  return true;
}

export async function moveInHistory(
  app: PDFApp,
  direction: 'redo' | 'undo',
): Promise<void> {
  await attempt(app, async () => {
    if (await moveInTyping(app, direction)) {
      return;
    }
    await finishTyping(app);
    await endNudge();

    if (direction === 'undo' && undoRedactions(app)) {
      return;
    }
    const { pages } = app.getState();

    await app.engine[direction]();
    const changedPage = app
      .getState()
      .pages.find(({ id, version }) =>
        pages.every((page) => page.id !== id || page.version !== version),
      );

    if (changedPage) {
      app.setState({
        scrollRequest: { isOnlyIfHidden: true, pageId: changedPage.id },
      });
    }
  });
}

/** The tools for the text are used at once on the one that is selected. */
export async function selectTool(app: PDFApp, tool: Tool): Promise<void> {
  await finishTyping(app);
  await attempt(app, async () => {
    if (tool !== 'select') {
      checkPermission(app, PERMISSIONS[tool]);
    }
    if (
      (tool === 'redact' || isMarkTool(tool)) &&
      (await markText(app, tool))
    ) {
      app.setState({ tool: tool === 'redact' ? tool : 'select' });
      return;
    }
    clearSelection(app);
    app.setState({ message: undefined, tool });

    if (tool === 'text' && !app.getState().hasTextStyle) {
      const { currentIndex, pages } = app.getState();
      const text = await app.engine.getBodyStyle(pages[currentIndex].id);

      if (text) {
        app.setState(({ styles }) => ({ styles: { ...styles, text } }));
      }
    }
  });
}

/** What Escape does until the pointer is released. */
export function setGesture({ gesture }: PDFApp, cancel?: () => void): void {
  gesture.current = cancel;
}
