import { type FunctionComponent } from 'preact';

import classes from '../Toolbar.module.css';

export type ToolSelectProps = {
  label: string;
  onChange: (value: string) => void;
  options: readonly { label: string; value: string }[];
  value: string;
  width: string;
};

/** Has the current value too when it is not one of the usual ones. */
export const ToolSelect: FunctionComponent<ToolSelectProps> = ({
  label,
  onChange,
  options,
  value,
  width,
}) => (
  <select
    aria-label={label}
    className={classes.select}
    onChange={({ currentTarget }) => onChange(currentTarget.value)}
    style={{ width }}
    title={label}
    value={value}
  >
    {!options.some((option) => option.value === value) && (
      <option value={value}>{value}</option>
    )}
    {options.map((option) => (
      <option key={option.value} value={option.value}>
        {option.label}
      </option>
    ))}
  </select>
);
