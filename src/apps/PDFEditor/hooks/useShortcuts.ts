import { useRef } from 'preact/hooks';

import { useEventListener } from '@/platform/hooks/useEventListener';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { isTyping } from '@/platform/utils/isTyping';

import { openPickedFile, print, save, saveAs } from '../store/fileActions';
import { deleteSelected, nudgeSelected } from '../store/objectActions';
import { type PDFApp, type Tool } from '../store/PDFApp';
import { moveInSearch } from '../store/searchActions';
import {
  clearSelection,
  cycleSelection,
  editSelectedText,
} from '../store/selectionActions';
import { escape, moveInHistory, selectTool } from '../store/toolActions';
import { zoom } from '../store/viewActions';
import { selectPageText } from '../utils/nativeSelection';

export const TOOL_KEYS: Record<Tool, string> = {
  arrow: 'A',
  ellipse: 'E',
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

      if (
        !selection ||
        typing ||
        (target !== app.typingField.current &&
          (target as Element).closest(
            'a, button, input, select, textarea, [role=listbox], [role=tree]',
          ))
      ) {
        return false;
      }
      action();
    };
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
      Enter: onSelection(() => void editSelectedText(app)),
      // Otherwise it is for the input method
      Escape: ({ isComposing }) => !isComposing && void escape(app),
      PageDown: onPage(() => app.viewer.current?.scrollPage(1)),
      PageUp: onPage(() => app.viewer.current?.scrollPage(-1)),
      'Shift+Tab': onSelection(() => cycleSelection(app, -1)),
      Tab: onSelection(() => cycleSelection(app, 1)),
    },
    active,
  );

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
