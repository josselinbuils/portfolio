import cn from 'classnames';
import { type ButtonHTMLAttributes, type FunctionComponent } from 'preact';

import { Icon, type IconName } from '../Icon/Icon';
import classes from './Pill.module.css';

export type PillProps = ButtonHTMLAttributes & {
  icon?: IconName;
  isPressed?: boolean;
  /** One of a few choices: it only has a color once chosen. */
  isQuiet?: boolean;
};

export const Pill: FunctionComponent<PillProps> = ({
  children,
  icon,
  isPressed,
  isQuiet = false,
  ...forwardedProps
}) => (
  <button
    aria-pressed={isPressed}
    className={cn(classes.pill, {
      [classes.quiet]: isQuiet,
      [classes.round]: !children,
    })}
    type="button"
    {...forwardedProps}
  >
    {icon && <Icon name={icon} />}
    {children}
  </button>
);
