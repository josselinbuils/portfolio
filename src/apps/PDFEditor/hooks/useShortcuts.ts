import { useRef } from 'preact/hooks';

import { useEventListener } from '@/platform/hooks/useEventListener';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { isTyping } from '@/platform/utils/isTyping';

import { openPickedFile, print, save, saveAs } from '../store/fileActions';
import {
  addFieldOnScreen,
  duplicateFields,
  fillField,
} from '../store/formActions';
import { deleteSelected, nudgeSelected } from '../store/objectActions';
import { type PDFApp, type Tool } from '../store/PDFApp';
import { moveInSearch } from '../store/searchActions';
import {
  clearSelection,
  cycleSelection,
  editSelectedText,
  getSelection,
} from '../store/selectionActions';
import { escape, moveInHistory, selectTool } from '../store/toolActions';
import { zoom } from '../store/viewActions';
import { selectPageText } from '../utils/nativeSelection';

export const TOOL_KEYS: Record<Tool, string> = {
  arrow: 'A',
  ellipse: 'E',
  field: 'F',
  highlight: 'H',
  ink: 'P',
  line: 'L',
  note: 'N',
  rectangle: 'R',
  redact: 'X',
  select: 'V',
  strikeout: 'S',
  text: 'T',
  underline: 'U',
};

const LARGE_NUDGE = 10;

export function useShortcuts(app: PDFApp, active: boolean): void {
  /** The one where something was just typed. */
  const typedFieldRef = useRef<EventTarget | null>(null);

  useEventListener(
    'input',
    ({ target }) => {
      // The other fields, such as the boxes to check, do not have a caret
      typedFieldRef.current =
        typeof (target as HTMLInputElement).selectionStart === 'number'
          ? target
          : null;
    },
    active,
  );
  useEventListener(
    'focusout',
    () => {
      typedFieldRef.current = null;
    },
    active,
  );

  /** Out of any field. */
  function onPage(action: () => void) {
    return (event: KeyboardEvent) => {
      if (isTyping(event) || app.getState().status !== 'open') {
        return false;
      }
      action();
    };
  }

  /** On what is selected, unless its text is being edited. */
  function onSelection(action: () => void) {
    return ({ target }: KeyboardEvent) => {
      const { selection, typing } = app.getState();

      if (!selection || typing || isOnControl(target)) {
        return false;
      }
      action();
    };
  }

  /** While the tool of the fields has none to arrange. */
  function onFieldTool(action: () => void) {
    return ({ target }: KeyboardEvent) => {
      const { selection, status, tool } = app.getState();

      if (
        tool !== 'field' ||
        selection ||
        status !== 'open' ||
        isOnControl(target)
      ) {
        return false;
      }
      action();
    };
  }

  function isOnControl(target: EventTarget | null): boolean {
    return (
      target !== app.typingField.current &&
      (target as Element).closest(
        'a, button, input, select, textarea, [role=listbox], [role=tree]',
      ) !== null
    );
  }

  useKeyMap(
    {
      ...Object.fromEntries(
        Object.entries(TOOL_KEYS).map(([tool, key]) => [
          key,
          onPage(() => void selectTool(app, tool as Tool)),
        ]),
      ),
      ...Object.fromEntries(
        [
          { dx: 0, dy: 1, key: 'ArrowDown' },
          { dx: -1, dy: 0, key: 'ArrowLeft' },
          { dx: 1, dy: 0, key: 'ArrowRight' },
          { dx: 0, dy: -1, key: 'ArrowUp' },
        ].flatMap(({ dx, dy, key }) => [
          [key, onSelection(() => nudgeSelected(app, dx, dy))],
          [
            `Shift+${key}`,
            onSelection(() =>
              nudgeSelected(app, dx * LARGE_NUDGE, dy * LARGE_NUDGE),
            ),
          ],
        ]),
      ),
      'Backspace,Delete': onSelection(() => void deleteSelected(app)),
      'CtrlCmd+0': () => app.setState({ isFitWidth: true }),
      'CtrlCmd+-': () => zoom(app, 'out'),
      'CtrlCmd+=,CtrlCmd++,CtrlCmd+Shift++': () => zoom(app, 'in'),
      'CtrlCmd+A': (event) => {
        const { currentIndex, pages, status, typing } = app.getState();

        if (
          status !== 'open' ||
          (isTyping(event) &&
            (typing || event.target !== app.typingField.current))
        ) {
          return false;
        }
        clearSelection(app);
        selectPageText(app, pages[currentIndex].id);
      },
      'CtrlCmd+D': (event) =>
        app.getState().selection?.type === 'fields' &&
        onSelection(() => void duplicateFields(app))(event),
      'CtrlCmd+F': () => {
        if (app.getState().status !== 'open') {
          return false;
        }
        app.setState(({ search }) => ({
          // Another object, so that its field takes the focus again
          search: search
            ? { ...search }
            : { activeIndex: -1, isOver: true, matches: [], query: '' },
        }));
      },
      'CtrlCmd+G': () => moveInSearch(app, 1),
      'CtrlCmd+O': () => void openPickedFile(app),
      'CtrlCmd+P': () => void print(app),
      'CtrlCmd+S': () => void save(app),
      'CtrlCmd+Shift+G': () => moveInSearch(app, -1),
      'CtrlCmd+Shift+S': () => void saveAs(app),
      'CtrlCmd+Y,CtrlCmd+Shift+Z': onHistory('redo'),
      'CtrlCmd+Z': onHistory('undo'),
      Enter: (event) =>
        onSelection(startEditing)(event) !== false ||
        onFieldTool(() => addFieldOnScreen(app))(event),
      // Otherwise it is for the input method
      Escape: ({ isComposing }) => !isComposing && void escape(app),
      PageDown: onPage(() => app.viewer.current?.scrollPage(1)),
      PageUp: onPage(() => app.viewer.current?.scrollPage(-1)),
      'Shift+Tab': onSelection(() => cycleSelection(app, -1)),
      Tab: (event) =>
        onSelection(() => cycleSelection(app, 1))(event) !== false ||
        onFieldTool(() => cycleSelection(app, 1))(event),
    },
    active,
  );

  /** Types in the selected text, or fills in the selected field. */
  function startEditing(): void {
    const item = getSelection(app).at(0);

    if (item?.type === 'fields') {
      fillField(app, item.field);
    } else {
      void editSelectedText(app);
    }
  }

  /** A field has its own history while something is typed in it. */
  function onHistory(direction: 'redo' | 'undo') {
    return (event: KeyboardEvent) => {
      if (
        event.target === typedFieldRef.current &&
        event.target !== app.typingField.current
      ) {
        return false;
      }
      void moveInHistory(app, direction);
    };
  }
}
