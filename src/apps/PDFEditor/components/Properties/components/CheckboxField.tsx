import { type FunctionComponent } from 'preact';

import classes from '../Properties.module.css';

export type CheckboxFieldProps = {
  label: string;
  onChange: (value: boolean) => void;
  value: boolean;
};

export const CheckboxField: FunctionComponent<CheckboxFieldProps> = ({
  label,
  onChange,
  value,
}) => (
  <label className={classes.checkbox}>
    <input
      checked={value}
      onChange={({ currentTarget }) => onChange(currentTarget.checked)}
      type="checkbox"
    />
    {label}
  </label>
);
