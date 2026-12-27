import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import {
  LabelledButton,
  type LabelledButtonProps,
} from '@/platform/components/LabelledButton';

import { Icon, type IconName } from './Icon';
import classes from './ToolButton.module.css';

export type ToolButtonProps = Omit<LabelledButtonProps, 'icon'> & {
  className?: string;
  /** Tells that it opens something. */
  hasChevron?: boolean;
  icon?: IconName;
};

export const ToolButton: FunctionComponent<ToolButtonProps> = ({
  children,
  className,
  hasChevron = false,
  icon,
  ...forwardedProps
}) => (
  <LabelledButton
    className={cn(
      classes.toolButton,
      { [classes.wide]: hasChevron },
      className,
    )}
    {...forwardedProps}
  >
    {icon && <Icon name={icon} />}
    {children}
    {hasChevron && <Icon name="down" size={13} />}
  </LabelledButton>
);
