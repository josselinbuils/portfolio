import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { type LabelledButtonProps } from '@/platform/components/LabelledButton';

import classes from './ToolButton.module.css';

export type ToolButtonProps = Omit<
  LabelledButtonProps,
  'children' | 'className' | 'keys'
> & { className?: string };

/** An icon above its name. */
export const ToolButton: FunctionComponent<ToolButtonProps> = ({
  className,
  icon,
  isPressed,
  label,
  ...forwardedProps
}) => (
  <button
    aria-pressed={isPressed}
    className={cn(classes.toolButton, className)}
    onMouseDown={keepFocus}
    type="button"
    {...forwardedProps}
  >
    {icon && <FontAwesomeIcon icon={icon} />}
    <span>{label}</span>
  </button>
);

/** The space bar plays the film after a click. */
export function keepFocus(event: MouseEvent): void {
  event.preventDefault();
}
