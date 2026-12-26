import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import cn from 'classnames';
import { type ButtonHTMLAttributes, type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { makeKeysHumanReadable, normaliseKeys } from '@/platform/utils/keys';

import classes from '../Toolbar.module.css';

export type ToolButtonProps = ButtonHTMLAttributes & {
  className?: string;
  icon?: IconDefinition;
  isPressed?: boolean;
  /** Shortcut, as in useKeyMap. */
  keys?: string;
  label: string;
};

/** Shows its children when it has no icon. */
export const ToolButton: FunctionComponent<ToolButtonProps> = ({
  children,
  className,
  icon,
  isPressed,
  keys,
  label,
  ...forwardedProps
}) => (
  <button
    aria-label={label}
    aria-pressed={isPressed}
    className={cn(classes.tool, className)}
    title={
      keys ? `${label} (${makeKeysHumanReadable(normaliseKeys(keys))})` : label
    }
    type="button"
    {...forwardedProps}
  >
    {icon && <FontAwesomeIcon icon={icon} />}
    {children}
  </button>
);
