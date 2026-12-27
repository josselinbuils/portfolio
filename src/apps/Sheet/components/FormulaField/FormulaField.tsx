import cn from 'classnames';
import {
  type CSSProperties,
  type FunctionComponent,
  type JSX,
  type RefObject,
} from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';

import { FUNCTIONS } from '../../formulas/FUNCTIONS';
import { useSheetStore } from '../../store/useSheetStore';
import { getOpenFunction, getReferences } from '../../store/utils/formulaText';
import { REFERENCE_COLORS } from '../../store/utils/referenceColors';
import { Hint } from './components/Hint';
import classes from './FormulaField.module.css';
import { handleEditingKey } from './helpers/handleEditingKey';
import { useCompletion } from './hooks/useCompletion';

export type FormulaFieldProps = {
  /** The arrows always move the caret. */
  areArrowsFree?: boolean;
  className?: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  label: string;
  /** Called once a key has ended what was typed. */
  onDone?: () => void;
  onFocus?: () => void;
  /** For the keys received while nothing is typed. */
  onIdleKeyDown?: (event: KeyboardEvent) => void;
  onType: (text: string) => void;
  style?: CSSProperties;
  text: string;
};

/** The ones that an open menu takes. */
const MENU_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab']);

/** Text of a cell, with the colors that its references have in the grid. */
export const FormulaField: FunctionComponent<FormulaFieldProps> = ({
  areArrowsFree = false,
  className,
  inputRef,
  label,
  onDone,
  onFocus,
  onIdleKeyDown,
  onType,
  style,
  text,
}) => {
  const caret = useSheetStore(({ editing }) => editing?.caret);
  const isEditing = useSheetStore(({ editing }) => editing !== undefined);
  const [hint, setHint] = useState<{ index: number; name: string }>();
  const { complete, completionElement, isCompleting } = useCompletion(inputRef);
  const hintedFunction =
    isEditing && !isCompleting
      ? FUNCTIONS.find(({ name }) => name === hint?.name)
      : undefined;

  useLayoutEffect(() => {
    if (caret !== undefined && document.activeElement === inputRef.current) {
      inputRef.current?.setSelectionRange(caret, caret);
    }
  }, [caret, inputRef, text]);

  function updateHint(input: HTMLTextAreaElement) {
    const openFunction = getOpenFunction(input.value, input.selectionStart);

    setHint(
      openFunction && {
        index: openFunction.argumentIndex,
        name: openFunction.name,
      },
    );
  }

  return (
    <div className={cn(classes.field, className)} style={style}>
      <div aria-hidden className={classes.text}>
        {getColoredText(text)}
        {/* Gives a height to the last line even if it is empty */}
        {'\u200b'}
      </div>
      <textarea
        aria-label={label}
        autoCapitalize="off"
        autoComplete="off"
        className={classes.input}
        onBlur={() => setHint(undefined)}
        onClick={({ currentTarget }) => updateHint(currentTarget)}
        onFocus={onFocus}
        onInput={({ currentTarget }) => {
          const { selectionStart, value } = currentTarget;
          onType(value);

          if (!useSheetStore.getState().editing) {
            // This cell cannot be typed over
            currentTarget.value = text;
            currentTarget.select();
            return;
          }
          complete(value, selectionStart);
          updateHint(currentTarget);
        }}
        onKeyDown={(event) => {
          if (
            event.isComposing ||
            (MENU_KEYS.has(event.key) &&
              document.querySelector('[role="menu"]') !== null)
          ) {
            return;
          }
          if (!isEditing) {
            onIdleKeyDown?.(event);
          } else if (
            handleEditingKey(event, event.currentTarget, areArrowsFree)
          ) {
            event.preventDefault();

            if (!useSheetStore.getState().editing) {
              onDone?.();
            }
          }
        }}
        onKeyUp={({ currentTarget }) => updateHint(currentTarget)}
        ref={inputRef}
        rows={1}
        spellcheck={false}
        value={text}
      />
      {completionElement}
      {hintedFunction && (
        <Hint
          inputRef={inputRef}
          name={hintedFunction.name}
          parameters={hintedFunction.parameters}
          selectedIndex={hint?.index ?? 0}
        />
      )}
    </div>
  );
};

function getColoredText(text: string): (JSX.Element | string)[] {
  const parts: (JSX.Element | string)[] = [];
  let end = 0;

  getReferences(text).forEach((reference, index) => {
    parts.push(
      text.slice(end, reference.start),
      <span
        key={reference.start}
        style={{ color: REFERENCE_COLORS[index % REFERENCE_COLORS.length] }}
      >
        {text.slice(reference.start, reference.end)}
      </span>,
    );
    ({ end } = reference);
  });
  return [...parts, text.slice(end)];
}
