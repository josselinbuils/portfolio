import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import cn from 'classnames';
import {
  type ComponentChildren,
  type FunctionComponent,
  type JSX,
} from 'preact';
import { useId, useRef, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { isTyping } from '@/platform/utils/isTyping';

import classes from './PopoverMenu.module.css';

export type PopoverItemProps = {
  detail?: ComponentChildren;
  icon: IconDefinition | JSX.Element;
  /** Missing when it is not a mode. */
  isActive?: boolean;
  isDangerous?: boolean;
  /** Under the text, next to a larger icon. */
  note?: string;
  onClick: () => void;
  title?: string;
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
  isActive,
  isDangerous = false,
  note,
  onClick,
  title,
}) => (
  <button
    aria-pressed={isActive}
    className={cn(classes.item, {
      [classes.dangerous]: isDangerous,
      [classes.withNote]: note !== undefined,
    })}
    onClick={({ currentTarget }) => {
      currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
      onClick();
    }}
    title={title}
    type="button"
  >
    {'iconName' in icon ? <FontAwesomeIcon icon={icon} /> : icon}
    <span className={classes.text}>
      {children}
      {note !== undefined && <span className={classes.note}>{note}</span>}
    </span>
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
  const menuRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  // The keys are not shortcuts of the app while it is open
  useKeyMap(
    {
      ArrowDown: (event) => moveFocus(event, menuRef.current!, 1),
      ArrowUp: (event) => moveFocus(event, menuRef.current!, -1),
      // The browser closes it
      Escape: () => false,
    },
    isOpen,
    2,
  );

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
      <div
        className={cn(classes.menu, className)}
        id={id}
        onToggle={({ newState }) => setIsOpen(newState === 'open')}
        popover="auto"
        ref={menuRef}
      >
        {children}
      </div>
    </>
  );
};

function moveFocus(
  event: KeyboardEvent,
  menu: HTMLElement,
  step: -1 | 1,
): false | void {
  // A list also has its own use of these keys
  if (isTyping(event)) {
    return false;
  }
  const items = [
    ...menu.querySelectorAll<HTMLElement>('button, input, select:enabled'),
  ];
  const index = items.indexOf(document.activeElement as HTMLElement);

  // The last one comes before the first one
  items
    .at((index === -1 && step === -1 ? -1 : index + step) % items.length)
    ?.focus();
}
