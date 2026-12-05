import cn from 'classnames';
import { type ComponentChildren, type FunctionComponent } from 'preact';

import classes from './Toolbar.module.css';

export type ToolbarProps = {
  children: ComponentChildren;
  className?: string;
};

export const Toolbar: FunctionComponent<ToolbarProps> = ({
  children,
  className,
}) => <div className={cn(classes.toolbar, className)}>{children}</div>;
