import { type ComponentChildren, type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import classes from '../Toolbar.module.css';
import { ToolButton, type ToolButtonProps } from './ToolButton';

export type PopoverButtonProps = Pick<ToolButtonProps, 'icon' | 'label'> & {
  children: ComponentChildren;
  /** Under the icon. */
  mark?: ComponentChildren;
  onOpen?: (popover: HTMLElement) => void;
};

export const PopoverButton: FunctionComponent<PopoverButtonProps> = ({
  children,
  icon,
  label,
  mark,
  onOpen,
}) => {
  const id = useId();

  return (
    <>
      <ToolButton icon={icon} label={label} popovertarget={id}>
        {mark}
      </ToolButton>
      <div
        aria-label={label}
        className={classes.popover}
        id={id}
        onToggle={({ currentTarget, newState }) => {
          if (newState === 'open') {
            onOpen?.(currentTarget);
          }
        }}
        popover="auto"
        role="group"
      >
        {children}
      </div>
    </>
  );
};
