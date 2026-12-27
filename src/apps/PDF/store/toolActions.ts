import { getFrameBox } from '../engine/core/geometry';
import { type Permissions } from '../types/Document';
import { getSelectedTexts } from '../utils/nativeSelection';
import { getRangeFrames } from '../utils/textPlaces';
import { attempt, checkPermission, showMessage } from './messages';
import {
  addAnnotation,
  endNudge,
  markRedactions,
  undoRedactions,
} from './objectActions';
import {
  type DrawingTool,
  type MarkTool,
  type PDFApp,
  type ShapeTool,
  type Tool,
} from './PDFApp';
import { clearSelection } from './selectionActions';
import { cancelTyping, finishTyping, moveInTyping } from './typingActions';

/** What to do with the tools that do not show it by themselves. */
const HINTS: Partial<Record<Tool, string>> = {
  field:
    'Click or draw on the page to add a field. Click a field to change it, drag it to move it.',
  redact: 'Select the text or draw over the areas to remove for good.',
};

const PERMISSIONS: Record<
  Exclude<Tool, 'read' | 'select'>,
  keyof Permissions
> = {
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
  const { openNote, popover, search, selection, tool, typing } = app.getState();
  const cancelGesture = app.gesture.current;

  if (cancelGesture) {
    setGesture(app);
    cancelGesture();
  } else if (popover ?? openNote) {
    app.setState({ openNote: undefined, popover: undefined });
  } else if (typing) {
    await cancelTyping(app);
  } else if (tool !== 'read' && tool !== 'select') {
    app.setState({ tool: 'select' });
  } else if (selection) {
    clearSelection(app);
  } else if (document.getSelection()?.isCollapsed === false) {
    document.getSelection()?.empty();
  } else if (search) {
    app.setState({ search: undefined });
  } else {
    app.setState({ message: undefined, tool: 'read' });
  }
}

export function isDrawingTool(tool: Tool): tool is DrawingTool {
  return tool === 'ink' || isShapeTool(tool);
}

export function isMarkTool(tool: Tool): tool is MarkTool {
  return ['highlight', 'strikeout', 'underline'].includes(tool);
}

export function isShapeTool(tool: Tool): tool is ShapeTool {
  return ['arrow', 'ellipse', 'line', 'rectangle'].includes(tool);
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
    if (tool !== 'read' && tool !== 'select') {
      checkPermission(app, PERMISSIONS[tool]);
    }
    app.setState(({ styles }) => ({
      openNote: undefined,
      popover: undefined,
      styles: {
        ...styles,
        ...(isMarkTool(tool) && { mark: tool }),
        ...(isShapeTool(tool) && { shape: tool }),
      },
    }));

    if (
      (tool === 'redact' || isMarkTool(tool)) &&
      (await markText(app, tool))
    ) {
      app.setState({ tool: tool === 'redact' ? tool : 'select' });
      return;
    }
    clearSelection(app);
    app.setState({ message: undefined, tool });
    const hint = HINTS[tool];

    if (hint) {
      showMessage(app, hint);
    }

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

/** Leaves the reading, and tells the first time what can be done. */
export async function startEditing(app: PDFApp): Promise<void> {
  await selectTool(app, 'select');

  if (!app.getState().hasEdited) {
    app.setState({ hasEdited: true });
    showMessage(
      app,
      'Click a text or a picture to change it. Double-click a text to type in it.',
    );
  }
}
