import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import classes from './Figures.module.css';

export const Figures: FunctionComponent<{ className?: string }> = ({
  children,
  className,
}) => <p className={cn(classes.figures, className)}>{children}</p>;
