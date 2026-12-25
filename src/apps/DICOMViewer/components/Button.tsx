import cn from 'classnames';
import { type ButtonHTMLAttributes, type FunctionComponent } from 'preact';

import classes from './Button.module.css';

export const Button: FunctionComponent<
  ButtonHTMLAttributes & { className?: string }
> = ({ className, ...forwardedProps }) => (
  <button
    className={cn(classes.button, className)}
    type="button"
    {...forwardedProps}
  />
);
