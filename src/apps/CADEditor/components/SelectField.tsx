import { type FunctionComponent } from 'preact';

import classes from './Field.module.css';

export type SelectFieldProps = {
  label: string;
  onChange: (value: string) => void;
  /** Value and text of each one. */
  options: string[][];
  value: string;
};

export const SelectField: FunctionComponent<SelectFieldProps> = ({
  label,
  onChange,
  options,
  value,
}) => (
  <label className={classes.field}>
    {label}
    <select
      onChange={({ currentTarget }) => onChange(currentTarget.value)}
      value={value}
    >
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  </label>
);
