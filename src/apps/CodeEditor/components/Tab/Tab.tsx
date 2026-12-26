import { faFileCode } from '@fortawesome/free-solid-svg-icons/faFileCode';
import { type ButtonHTMLAttributes, type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from './Tab.module.css';

export type TabProps = ButtonHTMLAttributes & {
  selected: boolean;
};

export const Tab: FunctionComponent<TabProps> = ({
  children,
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
    <FontAwesomeIcon className={classes.icon} icon={faFileCode} />
    {children}
  </button>
);
