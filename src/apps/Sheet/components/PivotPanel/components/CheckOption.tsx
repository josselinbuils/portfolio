import { type FunctionComponent } from 'preact';

import classes from '../PivotPanel.module.css';

export type CheckOptionProps = {
  isChecked: boolean;
  /** Whether only a part of what it stands for is checked. */
  isPartial?: boolean;
  label: string;
  onToggle: () => void;
};

export const CheckOption: FunctionComponent<CheckOptionProps> = ({
  isChecked,
  isPartial = false,
  label,
  onToggle,
}) => (
  <label className={classes.option}>
    <input
      checked={isChecked}
      indeterminate={isPartial}
      onChange={onToggle}
      type="checkbox"
    />
    <span>{label}</span>
  </label>
);
