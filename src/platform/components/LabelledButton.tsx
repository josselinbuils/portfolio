import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { type ButtonHTMLAttributes, type FunctionComponent } from 'preact';

import { makeKeysHumanReadable, normaliseKeys } from '../utils/keys';
import { FontAwesomeIcon } from './FontAwesomeIcon/FontAwesomeIcon';

export type LabelledButtonProps = ButtonHTMLAttributes & {
  icon?: IconDefinition;
  isPressed?: boolean;
  /** Shortcut, as in useKeyMap. */
  keys?: string;
  label: string;
};

/** Its label is told by its tooltip and to the screen readers. */
export const LabelledButton: FunctionComponent<LabelledButtonProps> = ({
  children,
  icon,
  isPressed,
  keys,
  label,
  ...forwardedProps
}) => (
  <button
    aria-label={label}
    aria-pressed={isPressed}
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
