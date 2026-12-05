import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import cn from 'classnames';
import { type ButtonHTMLAttributes, type JSX, type Ref } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { WithTooltip } from '@/platform/components/Tooltip/WithTooltip';

import classes from './ToolButton.module.css';

export type ToolButtonProps = Omit<ButtonHTMLAttributes, 'icon' | 'title'> & {
  className?: string;
  icon: IconDefinition;
  ref?: Ref<HTMLButtonElement>;
  title: JSX.Element | string;
};

export const ToolButton = ({
  children,
  className,
  icon,
  ref,
  title,
  ...forwardedProps
}: ToolButtonProps) => (
  <WithTooltip className={classes.tooltip} title={title}>
    <button
      className={cn(classes.toolButton, className)}
      type="button"
      {...forwardedProps}
      ref={ref}
    >
      <FontAwesomeIcon icon={icon} />
      {children}
    </button>
  </WithTooltip>
);
