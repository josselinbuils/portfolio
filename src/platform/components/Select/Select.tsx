import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import classes from './Select.module.css';

export type SelectOption = { label: string; value: string };

export type SelectProps = {
  /** Also lists the value when it is not one of the options. */
  acceptsOthers?: boolean;
  /** Can set the variables that start with --select. */
  className?: string;
  disabled?: boolean;
  /** Font of each option, the one of the app if missing. */
  getFontFamily?: (value: string) => string;
  label: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  value: string;
};

export const Select: FunctionComponent<SelectProps> = ({
  acceptsOthers = false,
  className,
  disabled,
  getFontFamily,
  label,
  onChange,
  options,
  value,
}) => (
  <span className={cn(classes.select, className)}>
    <select
      aria-label={label}
      disabled={disabled}
      onChange={({ currentTarget }) => {
        const newValue = currentTarget.value;

        // Once the list has given the focus back, as the app can move it
        setTimeout(() => {
          // The app decides what is shown, and can receive the same choice again
          currentTarget.value = value;
          onChange(newValue);
        });
      }}
      onKeyDown={(event) => {
        // The shortcuts of the app wait while the list is open
        if (event.target !== event.currentTarget) {
          event.stopPropagation();
        }
      }}
      title={label}
      value={value}
    >
      {(acceptsOthers && !options.some((option) => option.value === value)
        ? [{ label: value, value }, ...options]
        : options
      ).map((option) => (
        <option
          key={option.value}
          style={{ fontFamily: getFontFamily?.(option.value) }}
          title=""
          value={option.value}
        >
          {option.label}
        </option>
      ))}
    </select>
  </span>
);
