import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import cn from 'classnames';
import { type ComponentChildren, type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from './PopoverMenu.module.css';

export type PopoverItemProps = {
  detail?: ComponentChildren;
  icon: IconDefinition;
  isDangerous?: boolean;
  onClick: () => void;
};

export type PopoverMenuProps = {
  /** What opens it. */
  button: ComponentChildren;
  buttonClassName?: string;
  className?: string;
  /** When the button has no text. */
  label?: string;
  title?: string;
};

/** Closes the menu it is in. */
export const PopoverItem: FunctionComponent<PopoverItemProps> = ({
  children,
  detail,
  icon,
  isDangerous = false,
  onClick,
}) => (
  <button
    className={cn(classes.item, { [classes.dangerous]: isDangerous })}
    onClick={({ currentTarget }) => {
      currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
      onClick();
    }}
    type="button"
  >
    <FontAwesomeIcon icon={icon} />
    <span className={classes.text}>{children}</span>
    {detail !== undefined && <span className={classes.detail}>{detail}</span>}
  </button>
);

/** Above everything, even the dialogs. */
export const PopoverMenu: FunctionComponent<PopoverMenuProps> = ({
  button,
  buttonClassName,
  children,
  className,
  label,
  title,
}) => {
  const id = useId();

  return (
    <>
      <button
        aria-label={label}
        className={buttonClassName}
        popovertarget={id}
        title={title}
        type="button"
      >
        {button}
      </button>
      <div className={cn(classes.menu, className)} id={id} popover="auto">
        {children}
      </div>
    </>
  );
};
