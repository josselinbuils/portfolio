import cn from 'classnames';
import { type FunctionComponent, type JSX, type TargetedEvent } from 'preact';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';

import { useTooltip } from '@/platform/components/Tooltip/useTooltip';
import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useElementSize } from '@/platform/hooks/useElementSize';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { cancelable } from '@/platform/utils/cancelable';

import { MAX_SHARED_CODE_LENGTH } from '../../constants';
import { type ClientState } from '../../interfaces/ClientState';
import { type CodePosition } from '../../interfaces/CodePosition';
import { type CursorPosition } from '../../interfaces/CursorPosition';
import { type EditableState } from '../../interfaces/EditableState';
import { type EditorFile } from '../../interfaces/EditorFile';
import { type LintIssue } from '../../interfaces/LanguageService';
import { type Selection } from '../../interfaces/Selection';
import { createSelection } from '../../utils/createSelection';
import { getDiffs, moveSelection } from '../../utils/diffs';
import { getLanguageService } from '../../utils/getLanguageService';
import { highlightCode } from '../../utils/highlightCode/highlightCode';
import { spliceString } from '../../utils/spliceString';
import { ActiveLineHighlight } from './components/ActiveLineHighlight/ActiveLineHighlight';
import { CharacterLimitLine } from './components/CharacterLimitLine/CharacterLimitLine';
import { Cursor } from './components/Cursor/Cursor';
import { LineNumbers } from './components/LineNumbers/LineNumbers';
import { LintIssueHighlight } from './components/LintIssueHighlight/LintIssueHighlight';
import classes from './Editor.module.css';
import { type Completion, useAutoCompletion } from './hooks/useAutoCompletion';
import { useHistory } from './hooks/useHistory';
import { useSharedFile } from './hooks/useSharedFile/useSharedFile';
import { autoEditChange } from './utils/autoEditChange/autoEditChange';
import { comment } from './utils/comment';
import { duplicate } from './utils/duplicate';
import { formatCode } from './utils/formatCode';
import { getLineBeforeCursor } from './utils/getLineBeforeCursor';
import { getLineIndent } from './utils/getLineIndent';
import { getLineNumber } from './utils/getLineNumber';
import { getOffsetPosition } from './utils/getOffsetPosition';
import { getWidthWithoutPadding } from './utils/getWidthWithoutPadding';
import { indent } from './utils/indent';
import { isCodePortionEnd } from './utils/isCodePortionEnd';
import { moveLines } from './utils/moveLines';
import { unindent } from './utils/unindent';

const TOOLTIP_DISPLAY_DELAY_MS = 500;

export type EditorProps = {
  activeFile: EditorFile;
  className?: string;
  code: string;
  /** The changes that can be undone are forgotten when it changes. */
  historyKey: number;
  onChange: (code: string) => void;
  onClientStateUpdate: (clientState: ClientState) => void;
  onCursorPositionUpdate: (cursorPosition: CursorPosition) => void;
  /** Place of the cursor, each time it changes. */
  positionToShow?: CodePosition;
};

type FileView = EditableState & { scrollTop: number };

export const Editor: FunctionComponent<EditorProps> = ({
  activeFile,
  className,
  code,
  historyKey,
  onChange,
  onClientStateUpdate,
  onCursorPositionUpdate,
  positionToShow,
}) => {
  const [active, setActive] = useState(false);
  const [autoCompleteActive, setAutoCompleteActive] = useState(false);
  const [highlightedCode, setHighlightedCode] = useState<JSX.Element>();
  const [lintIssues, setLintIssues] = useState<LintIssue[]>([]);
  const [selection, setSelection] = useState<Selection>(() =>
    createSelection(0),
  );
  const [scrollTop, setScrollTop] = useState(0);
  const codeElementRef = useRef<HTMLDivElement>(null);
  const [textAreaElement, setTextAreaElement] =
    useState<HTMLTextAreaElement | null>(null);
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const views = useMemo(() => new Map<string, FileView>(), [historyKey]);
  const shownNameRef = useRef<string>(undefined);
  const codeRef = useDynamicRef(code);
  const cursorOffset = selection[0];
  // Renders the line numbers again when the lines are wrapped elsewhere
  useElementSize(codeElementRef);
  const {
    complete,
    hasCompletionItems,
    menuElement: autoCompletionMenuElement,
  } = useAutoCompletion({
    active: autoCompleteActive,
    code,
    cursorOffset,
    language: activeFile.language,
    lineIndent: getLineIndent(code, cursorOffset),
    menuClassName: classes.autoCompletionMenu,
    onCompletion: applyAutoCompletion,
    textAreaElement,
  });
  const applyState = useCallback(
    (state: EditableState): void => {
      onChange(state.code);
      setSelection(state.selection);
    },
    [onChange],
  );
  const { pushState } = useHistory({
    active: !activeFile.shared,
    applyState,
    code,
    fileName: activeFile.name,
    historyKey,
    selection,
  });
  const { clientState, updateClientState, updateSelection } = useSharedFile({
    active: activeFile.shared,
  });
  const isReadOnly = activeFile.shared && !clientState.isConnected;
  const { hideTooltip, showTooltip, tooltipElement, tooltipRef } = useTooltip({
    className: classes.infoTooltip,
    relativePosition: 'bottom-right',
  });
  const showPositionRef = useDynamicRef(showPosition);
  const tooltipTimeoutRef = useRef<number | undefined>(undefined);

  useKeyMap(
    {
      'Alt+Shift+ArrowDown': () => updateState(moveLines(code, selection, 1)),
      'Alt+Shift+ArrowUp': () => updateState(moveLines(code, selection, -1)),
      'CtrlCmd+:,CtrlCmd+/': () => updateState(comment(code, selection)),
      'CtrlCmd+D': () => updateState(duplicate(code, selection)),
      'CtrlCmd+S': format,
      Escape: () => {
        if (autoCompleteActive) {
          setAutoCompleteActive(false);
        }
      },
      'Shift+Tab': () => updateState(unindent(code, selection)),
      Tab: () => {
        if (hasCompletionItems) {
          void complete();
        } else {
          updateState(indent(code, selection));
        }
      },
    },
    active,
  );

  useLayoutEffect(() => {
    if (activeFile.shared) {
      applyState(clientState);
    }
  }, [activeFile.shared, applyState, clientState]);

  useEffect(() => {
    onClientStateUpdate(clientState);
  }, [clientState, onClientStateUpdate]);

  useLayoutEffect(() => {
    const { content, name, shared } = activeFile;
    const view = views.get(name);

    if (!shared) {
      const state = {
        code: content,
        selection: view
          ? moveSelection(view.selection, getDiffs(view.code, content))
          : createSelection(0),
      };

      // Changed on another device, or opened again with another content
      if (view && view.code !== content) {
        pushState(state, view);
      }
      applyState(state);
    }
    if (textAreaElement === null) {
      return;
    }
    if (shownNameRef.current !== name) {
      textAreaElement.focus();
      shownNameRef.current = name;
    }

    // The code of the file is displayed first
    const frameId = requestAnimationFrame(() => {
      textAreaElement.scrollTop = view?.scrollTop ?? 0;
    });

    return () => {
      cancelAnimationFrame(frameId);
      views.set(name, {
        code: textAreaElement.value,
        scrollTop: textAreaElement.scrollTop,
        selection: createSelection(
          textAreaElement.selectionStart,
          textAreaElement.selectionEnd,
        ),
      });
    };
  }, [activeFile, applyState, pushState, textAreaElement, views]);

  useLayoutEffect(() => {
    setHighlightedCode(
      highlightCode(
        code,
        activeFile.language,
        'react',
        selection[1] === selection[0] ? selection[0] : undefined,
      ),
    );
  }, [activeFile.language, code, selection]);

  useEffect(() => {
    setLintIssues([]);

    const languageService = getLanguageService(activeFile.language);
    let debounceTimeoutID: number | undefined;
    const [lintPromise, cancelLintPromise] = cancelable(
      new Promise<void>((resolve) => {
        debounceTimeoutID = window.setTimeout(resolve, 100);
      }).then(() => languageService.lint(code)),
    );

    void lintPromise.then(setLintIssues);

    return () => {
      window.clearTimeout(debounceTimeoutID);
      cancelLintPromise();
    };
  }, [activeFile.language, code]);

  useEffect(() => {
    const x = getLineBeforeCursor(code, cursorOffset).length + 1;
    const y = getLineNumber(code, cursorOffset) + 1;
    onCursorPositionUpdate({ offset: cursorOffset, x, y });
  }, [code, cursorOffset, onCursorPositionUpdate]);

  useLayoutEffect(() => {
    if (textAreaElement !== null) {
      const { selectionEnd, selectionStart } = textAreaElement;

      if (selectionStart !== selection[0] || selectionEnd !== selection[1]) {
        textAreaElement.setSelectionRange(selection[0], selection[1]);
      }
    }
  }, [code, selection, textAreaElement]);

  useLayoutEffect(() => {
    if (codeElementRef.current !== null) {
      codeElementRef.current.scrollTop = scrollTop;
    }
  }, [scrollTop]);

  useEffect(() => {
    if (positionToShow) {
      // The code of another file is displayed first
      const frameId = requestAnimationFrame(() =>
        showPositionRef.current(positionToShow),
      );
      return () => cancelAnimationFrame(frameId);
    }
  }, [positionToShow, showPositionRef]);

  function applyAutoCompletion({
    completion,
    newCursorOffset,
  }: Completion): void {
    insertText(completion, newCursorOffset);
  }

  function disableAutoCompletion(): void {
    if (autoCompleteActive) {
      setAutoCompleteActive(false);
    }
  }

  async function format(): Promise<void> {
    try {
      const { language } = activeFile;
      const formatted = await formatCode(code, cursorOffset, language);

      // The code may have changed in the meantime
      if (formatted.code !== code && codeRef.current === code) {
        updateState(formatted);
      }
    } catch (error) {
      console.error(error);
    }
  }

  function handleChange(event: TargetedEvent<HTMLTextAreaElement>): void {
    const newCode = event.currentTarget.value;
    const newCursorOffset = event.currentTarget.selectionStart;

    if (newCode.length > code.length) {
      const allowAutoComplete = isCodePortionEnd(code, cursorOffset);

      if (allowAutoComplete && !autoCompleteActive) {
        setAutoCompleteActive(true);
      }
    } else {
      disableAutoCompletion();
    }

    const currentState = { code, selection };
    const newState = autoEditChange(currentState, {
      code: newCode,
      selection: createSelection(newCursorOffset),
    });

    updateState(newState);
  }

  function handleMouseMove(event: MouseEvent) {
    if (tooltipTimeoutRef.current !== undefined) {
      window.clearTimeout(tooltipTimeoutRef.current);
    }

    const highlightedElement = Array.from(
      codeElementRef.current?.querySelectorAll<HTMLElement>('[data-offset]') ??
        [],
    )
      .filter((element) => element.firstElementChild === null)
      .find((element) => {
        const { offsetX, offsetY } = event;
        const { offsetHeight, offsetLeft, offsetWidth } = element;
        const offsetRight = offsetLeft + offsetWidth;
        const offsetTop = element.offsetTop - scrollTop;
        const offsetBottom = offsetTop + offsetHeight;

        return (
          offsetX >= offsetLeft &&
          offsetX <= offsetRight &&
          offsetY >= offsetTop &&
          offsetY <= offsetBottom
        );
      });

    if (highlightedElement !== undefined) {
      if (!tooltipElement) {
        tooltipTimeoutRef.current = window.setTimeout(() => {
          void (async () => {
            const { clientX: x } = event;
            const { bottom: y } = highlightedElement.getBoundingClientRect();
            const languageService = getLanguageService(activeFile.language);
            const elementCursorOffset = Number(
              highlightedElement.dataset.offset,
            );
            const quickInfo = await languageService.getQuickInfo(
              code,
              elementCursorOffset,
            );

            const elementCursorEndOffset =
              elementCursorOffset + highlightedElement.innerText.length;

            const elementIssues = lintIssues.filter(
              ({ start }) =>
                start >= elementCursorOffset && start <= elementCursorEndOffset,
            );

            if (quickInfo !== undefined || elementIssues.length > 0) {
              showTooltip({
                position: { x, y },
                title: (
                  <>
                    {elementIssues.map((issue) => (
                      <section
                        className={classes.infoTooltipIssue}
                        key={issue.message}
                      >
                        {issue.message}
                      </section>
                    ))}
                    {quickInfo}
                  </>
                ),
              });
            }
          })();
        }, TOOLTIP_DISPLAY_DELAY_MS);
      }
    } else if (tooltipElement) {
      const clientRect = tooltipRef.current?.getBoundingClientRect();

      if (clientRect) {
        const { clientX, clientY } = event;
        const { bottom, left, right, top } = clientRect;

        if (
          clientX >= left &&
          clientX <= right &&
          clientY >= top &&
          clientY <= bottom
        ) {
          return; // Cursor on the tooltip
        }
      }
      hideTooltip();
    }
  }

  function handleSelect(event: TargetedEvent<HTMLTextAreaElement>): void {
    if (!event.target) {
      return;
    }

    const { selectionEnd, selectionStart } =
      event.target as HTMLTextAreaElement;

    if (
      selectionEnd !== selectionStart ||
      !isCodePortionEnd(code, selectionStart)
    ) {
      setAutoCompleteActive(false);
    }

    if (selectionStart === selection[0] && selectionEnd === selection[1]) {
      return;
    }

    select(createSelection(selectionStart, selectionEnd));
  }

  function insertText(
    text: string,
    newCursorOffset: number = cursorOffset + text.length,
  ): void {
    updateState({
      code: spliceString(code, cursorOffset, 0, text),
      selection: createSelection(newCursorOffset),
    });
  }

  function select(newSelection: Selection): void {
    if (activeFile.shared) {
      updateSelection(newSelection);
    }
    setSelection(newSelection);
  }

  function showPosition({ column, line }: CodePosition): void {
    if (textAreaElement === null) {
      return;
    }
    const offset = code
      .split('\n')
      .slice(0, line - 1)
      .reduce((sum, text) => sum + text.length + 1, column - 1);

    select(createSelection(Math.min(offset, code.length)));
    textAreaElement.focus({ preventScroll: true });
    textAreaElement.scrollTo({
      top:
        getOffsetPosition(code, textAreaElement, offset).y -
        textAreaElement.clientHeight / 2,
    });
  }

  function updateState(newState: EditableState | undefined): void {
    if (newState === undefined || isReadOnly) {
      return;
    }
    if (activeFile.shared) {
      if (newState.code.length > MAX_SHARED_CODE_LENGTH) {
        return;
      }
      updateClientState(newState);
    } else {
      pushState(newState);
    }
    applyState(newState);
  }

  return (
    <div className={cn(classes.editor, className)}>
      <LineNumbers
        className={classes.lineNumbers}
        code={code}
        editorWidth={getWidthWithoutPadding(textAreaElement)}
        scrollTop={scrollTop}
        selection={selection}
      />
      <div className={classes.code} onMouseMove={handleMouseMove}>
        <div className={classes.highlightedCode} ref={codeElementRef}>
          {highlightedCode}
        </div>
        <div className={classes.graphicalObjects}>
          {textAreaElement && (
            <>
              <div
                className={classes.scrolledObjects}
                style={{ transform: `translateY(${-scrollTop}px)` }}
              >
                {activeFile.shared &&
                  clientState.cursors.map((cursor) => (
                    <Cursor
                      code={code}
                      color={cursor.color}
                      key={cursor.clientID}
                      parent={textAreaElement}
                      selection={cursor.selection}
                    />
                  ))}
                {lintIssues.map((issue) => (
                  <LintIssueHighlight
                    code={code}
                    issue={issue}
                    key={`${issue.start}_${issue.message}`}
                    parent={textAreaElement}
                  />
                ))}
                <ActiveLineHighlight
                  code={code}
                  parent={textAreaElement}
                  selection={selection}
                />
              </div>
              <CharacterLimitLine />
            </>
          )}
        </div>
        <textarea
          className={classes.textarea}
          onBlur={() => setActive(false)}
          onChange={handleChange}
          onClick={(event) => {
            // Waits for selectionEnd and selectionStart to be updated
            setTimeout(() => handleSelect(event), 0);
          }}
          onFocus={() => setActive(true)}
          onKeyDown={(event) => {
            // Waits for selectionEnd and selectionStart to be updated
            setTimeout(() => handleSelect(event), 0);
          }}
          onMouseDown={(event) => {
            disableAutoCompletion();
            // Waits for selectionEnd and selectionStart to be updated
            setTimeout(() => handleSelect(event), 0);
          }}
          onMouseLeave={({ relatedTarget }) => {
            if (relatedTarget !== tooltipRef.current) {
              if (tooltipTimeoutRef.current !== undefined) {
                window.clearTimeout(tooltipTimeoutRef.current);
              }
              hideTooltip();
            }
          }}
          onScroll={({ target }) =>
            setScrollTop((target as HTMLTextAreaElement).scrollTop)
          }
          onSelect={handleSelect}
          readOnly={isReadOnly}
          ref={setTextAreaElement}
          spellcheck={false}
          style={
            activeFile.shared
              ? { caretColor: clientState.cursorColor }
              : undefined
          }
          value={code}
        />
      </div>
      {autoCompletionMenuElement}
      {tooltipElement}
    </div>
  );
};
