import { type ComponentChildren, type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import classes from './Field.module.css';

export type ColorFieldProps = {
  /** Button beside the color. */
  children?: ComponentChildren;
  label: string;
  /** The color keeps changing while it is being chosen. */
  onChange: (value: string, isMoving: boolean) => void;
  /** Like #rrggbb. */
  value: string;
};

export const ColorField: FunctionComponent<ColorFieldProps> = ({
  children,
  label,
  onChange,
  value,
}) => {
  const isMovingRef = useRef(false);

  return (
    <label className={classes.field}>
      {label}
      <span className={classes.input}>
        <input
          aria-label={label}
          // Opens the picker of the browser, even from the keyboard
          onClick={() => {
            isMovingRef.current = false;
          }}
          onInput={({ currentTarget }) => {
            onChange(currentTarget.value, isMovingRef.current);
            isMovingRef.current = true;
          }}
          type="color"
          value={value}
        />
        {children}
      </span>
    </label>
  );
};
