import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faFileCode } from '@fortawesome/free-solid-svg-icons/faFileCode';
import { type ButtonHTMLAttributes, type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from './Tab.module.css';

export type TabProps = Omit<ButtonHTMLAttributes, 'icon'> & {
  icon?: IconDefinition;
  selected: boolean;
};

export const Tab: FunctionComponent<TabProps> = ({
  children,
  icon = faFileCode,
  selected,
  ...forwardedProps
}) => (
  <button
    aria-selected={selected}
    className={classes.tab}
    role="tab"
    type="button"
    {...forwardedProps}
  >
    <FontAwesomeIcon className={classes.icon} icon={icon} />
    {children}
  </button>
);
