import cn from 'classnames';
import { type ComponentChildren, type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import { Button } from './Button';
import classes from './PopoverButton.module.css';

export type PopoverButtonProps = {
  button: ComponentChildren;
  className?: string;
  /** When the button has no text. */
  label?: string;
};

/** Opens its children under it. */
export const PopoverButton: FunctionComponent<PopoverButtonProps> = ({
  button,
  children,
  className,
  label,
}) => {
  const id = useId();

  return (
    <>
      <Button aria-label={label} popovertarget={id} title={label}>
        {button}
      </Button>
      <div className={cn(classes.popover, className)} id={id} popover="auto">
        {children}
      </div>
    </>
  );
};
