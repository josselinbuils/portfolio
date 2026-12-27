import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { ToolButton, type ToolButtonProps } from '../../ToolButton';
import classes from './SplitButton.module.css';

/** A button followed by a narrow one, that is given as its child. */
export const SplitButton: FunctionComponent<ToolButtonProps> = ({
  children,
  ...buttonProps
}) => (
  <div
    className={cn(classes.splitButton, {
      [classes.pressed]: buttonProps.isPressed,
    })}
  >
    <ToolButton {...buttonProps} />
    {children}
  </div>
);
