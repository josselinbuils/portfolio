import { type FunctionComponent } from 'preact';

import classes from './Figure.module.css';

export type FigureProps = { label: string; unit: string; value: string };

export const Figure: FunctionComponent<FigureProps> = ({
  label,
  unit,
  value,
}) => (
  <div className={classes.figure}>
    <p>
      {value} <span>{unit}</span>
    </p>
    <p>{label}</p>
  </div>
);
