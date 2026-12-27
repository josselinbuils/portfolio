import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import classes from './Field.module.css';

export type NumberFieldProps = {
  /** Lets the user type the value straight away. */
  isFocused?: boolean;
  label: string;
  max?: number;
  min?: number;
  onChange: (value: number) => void;
  unit?: string;
  value: number;
};

export const NumberField: FunctionComponent<NumberFieldProps> = ({
  isFocused = false,
  label,
  max = Infinity,
  min = -Infinity,
  onChange,
  unit = 'mm',
  value,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string>();

  const isValid = (input: string) =>
    input !== '' && Number(input) >= min && Number(input) <= max;
  // The value may also be changed from elsewhere, by an undo for instance
  const isEditing =
    text !== undefined && (!isValid(text) || Number(text) === value);

  useEffect(() => {
    // The keyboard of a phone would hide what is being changed
    if (isFocused && !matchMedia('(pointer: coarse)').matches) {
      inputRef.current?.select();
    }
  }, [isFocused]);

  return (
    <label className={classes.field}>
      {label}
      <span className={classes.input}>
        <input
          aria-invalid={isEditing && !isValid(text)}
          onBlur={() => setText(undefined)}
          onInput={({ currentTarget }) => {
            setText(currentTarget.value);

            if (isValid(currentTarget.value)) {
              onChange(Number(currentTarget.value));
            }
          }}
          ref={inputRef}
          step="any"
          type="number"
          value={isEditing ? text : value}
        />
        {unit}
      </span>
    </label>
  );
};
