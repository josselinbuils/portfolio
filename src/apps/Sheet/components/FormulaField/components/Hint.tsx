import { type FunctionComponent, type RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

import classes from '../FormulaField.module.css';

export type HintProps = {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  name: string;
  parameters: readonly string[];
  selectedIndex: number;
};

/** Parameters of a function, under what is being typed. */
export const Hint: FunctionComponent<HintProps> = ({
  inputRef,
  name,
  parameters,
  selectedIndex,
}) => {
  const hintRef = useRef<HTMLDivElement>(null);
  // The last one can be repeated
  const index = Math.min(
    selectedIndex,
    parameters.length - (parameters.at(-1) === '…' ? 2 : 1),
  );

  useLayoutEffect(() => {
    const hint = hintRef.current;
    const input = inputRef.current;

    if (hint && input) {
      // Over all the rest, and free from the zoom of the cells
      hint.showPopover();

      const { bottom, left } = input.getBoundingClientRect();

      hint.style.left = `${Math.max(Math.min(left, window.innerWidth - hint.offsetWidth - 8), 8)}px`;
      hint.style.top = `${bottom + 6}px`;
    }
  });

  return (
    <div className={classes.hint} popover="manual" ref={hintRef}>
      {name}(
      {parameters.map((parameter, parameterIndex) => (
        <span key={parameter}>
          {parameterIndex > 0 && ', '}
          {parameterIndex === index ? <strong>{parameter}</strong> : parameter}
        </span>
      ))}
      )
    </div>
  );
};
