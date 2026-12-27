import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { useKeyMap } from '@/platform/hooks/useKeyMap';

import classes from '../Toolbar.module.css';

export type PopoverProps = {
  className?: string;
  /** The button that has it as `popovertarget` opens and closes it. */
  id: string;
  label: string;
};

export const Popover: FunctionComponent<PopoverProps> = ({
  children,
  className,
  id,
  label,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // The browser closes it, and the keys are not shortcuts of the app meanwhile
  useKeyMap({ Escape: () => false }, isOpen, 2);

  return (
    <div
      aria-label={label}
      className={cn(classes.popover, className)}
      id={id}
      onToggle={({ newState }) => setIsOpen(newState === 'open')}
      popover="auto"
      role="group"
    >
      {children}
    </div>
  );
};
