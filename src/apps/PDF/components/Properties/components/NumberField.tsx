import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { usePDFApp } from '../../../store/PDFApp';
import fieldClasses from '../../field.module.css';
import classes from '../Properties.module.css';

export type NumberFieldProps = {
  className?: string;
  /** Shown before the field. */
  label?: string;
  max?: number;
  min?: number;
  name?: string;
  onChange: (value: number) => void;
  value: number;
};

/** Gives the number once it is complete: with Enter, the arrows, or out of the field. */
export const NumberField: FunctionComponent<NumberFieldProps> = ({
  className,
  label,
  max = Infinity,
  min = -Infinity,
  name = label,
  onChange,
  value,
}) => {
  const app = usePDFApp();
  const [text, setText] = useState<string>();
  const shownValue = Math.round(value * 10) / 10;

  function apply(newValue = Number(text?.replace(',', '.'))): void {
    if (text?.trim() !== '' && Number.isFinite(newValue)) {
      const keptValue = Math.min(Math.max(newValue, min), max);

      if (keptValue !== shownValue) {
        onChange(keptValue);
      }
    }
    setText(undefined);
  }

  return (
    <label className={classes.field}>
      {label && <span>{label}</span>}
      <input
        aria-label={name}
        className={cn(fieldClasses.field, className)}
        inputMode="decimal"
        onBlur={() => text !== undefined && apply()}
        onFocus={({ currentTarget }) => currentTarget.select()}
        onInput={({ currentTarget }) => setText(currentTarget.value)}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 10 : 1;

          if (event.key === 'Enter') {
            if (text !== undefined) {
              apply();
            }
            event.stopPropagation();
            // So that the keys of the page work
            app.viewer.current?.focus();
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            apply(shownValue + (event.key === 'ArrowUp' ? step : -step));
          }
        }}
        type="text"
        value={text ?? shownValue}
      />
    </label>
  );
};
