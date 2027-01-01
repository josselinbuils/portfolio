import cn from 'classnames';
import { type ComponentChildren, type JSX } from 'preact';

import classes from './fields.module.css';
import { keepFocus } from './ToolButton';

export type ChoiceProps<Value> = {
  className?: string;
  label: string;
  onChange: (value: Value) => void;
  options: { content: ComponentChildren; value: Value }[];
  value: Value;
};

/** One of a few values, all in sight. */
export const Choice = <Value extends number | string>({
  className,
  label,
  onChange,
  options,
  value,
}: ChoiceProps<Value>): JSX.Element => (
  <div
    aria-label={label}
    className={cn(classes.choice, className)}
    role="group"
  >
    {options.map((option) => (
      <button
        aria-pressed={option.value === value}
        key={option.value}
        onClick={() => onChange(option.value)}
        onMouseDown={keepFocus}
        type="button"
      >
        {option.content}
      </button>
    ))}
  </div>
);
