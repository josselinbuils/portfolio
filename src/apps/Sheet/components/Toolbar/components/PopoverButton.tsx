import { type ComponentChildren, type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import classes from '../Toolbar.module.css';
import { ToolButton, type ToolButtonProps } from './ToolButton';

export type PopoverButtonProps = Pick<ToolButtonProps, 'icon' | 'label'> & {
  children: ComponentChildren;
  /** Under the icon. */
  mark?: ComponentChildren;
};

export const PopoverButton: FunctionComponent<PopoverButtonProps> = ({
  children,
  icon,
  label,
  mark,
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
        // Its field can be filled at once
        onToggle={({ currentTarget, newState }) => {
          if (newState === 'open') {
            currentTarget
              .querySelector<HTMLElement>('input[type="url"]')
              ?.focus();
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
