import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import {
  LabelledButton,
  type LabelledButtonProps,
} from '@/platform/components/LabelledButton';

import classes from '../Toolbar.module.css';

export type ToolButtonProps = LabelledButtonProps & { className?: string };

export const ToolButton: FunctionComponent<ToolButtonProps> = ({
  className,
  ...forwardedProps
}) => (
  <LabelledButton className={cn(classes.tool, className)} {...forwardedProps} />
);
