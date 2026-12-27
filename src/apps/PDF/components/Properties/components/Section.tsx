import { type FunctionComponent } from 'preact';

import classes from '../Properties.module.css';

/** Controls under their name. */
export const Section: FunctionComponent<{ label: string }> = ({
  children,
  label,
}) => (
  <div aria-label={label} className={classes.section} role="group">
    <span aria-hidden>{label}</span>
    <div className={classes.row}>{children}</div>
  </div>
);
