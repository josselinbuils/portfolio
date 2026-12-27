import { type FunctionComponent } from 'preact';

import classes from './Switch.module.css';

export type SwitchProps = {
  isOn: boolean;
  /** Told to the screen readers. */
  label: string;
  onChange: (isOn: boolean) => void;
};

export const Switch: FunctionComponent<SwitchProps> = ({
  isOn,
  label,
  onChange,
}) => (
  <button
    aria-checked={isOn}
    aria-label={label}
    className={classes.switch}
    onClick={() => onChange(!isOn)}
    role="switch"
    type="button"
  />
);
