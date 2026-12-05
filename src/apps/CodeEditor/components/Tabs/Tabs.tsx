import cn from 'classnames';
import { type ComponentChildren, type FunctionComponent } from 'preact';

import classes from './Tabs.module.css';

export type TabsProps = {
  children: ComponentChildren;
  className?: string;
};

export const Tabs: FunctionComponent<TabsProps> = ({ children, className }) => (
  <div aria-label="tabs" className={cn(classes.tabs, className)} role="tablist">
    {children}
  </div>
);
