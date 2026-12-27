import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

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
  <div className={classes.field}>
    {label}
    <Select
      label={label}
      onChange={onChange}
      options={options.map(([key, text]) => ({ label: text, value: key }))}
      value={value}
    />
  </div>
);
