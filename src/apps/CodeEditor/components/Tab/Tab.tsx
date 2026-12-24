import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faFileCode } from '@fortawesome/free-solid-svg-icons/faFileCode';
import cn from 'classnames';
import { type ButtonHTMLAttributes, type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from './Tab.module.css';

export type TabProps = Omit<ButtonHTMLAttributes, 'icon'> & {
  className?: string;
  icon?: IconDefinition;
  selected: boolean;
};

export const Tab: FunctionComponent<TabProps> = ({
  children,
  className,
  icon = faFileCode,
  selected,
  ...forwardedProps
}) => (
  <button
    aria-selected={selected}
    className={cn(classes.tab, className)}
    role="tab"
    type="button"
    {...forwardedProps}
  >
    <FontAwesomeIcon className={classes.icon} icon={icon} />
    {children}
  </button>
);
