import { type FunctionComponent } from 'preact';

import { ToolButton, type ToolButtonProps } from '../ToolButton';
import { type AppMenuItem, useAppMenu } from './useAppMenu';

export type MenuButtonProps = ToolButtonProps & {
  getItems: () => AppMenuItem[];
  /** Which side of the button the menu follows. */
  side?: 'left' | 'right';
  /** Of the menu, in pixels. */
  width: number;
};

const GAP = 9;

export const MenuButton: FunctionComponent<MenuButtonProps> = ({
  getItems,
  side = 'left',
  width,
  ...forwardedProps
}) => {
  const { isMenuDisplayed, menuElement, showItems } = useAppMenu();

  return (
    <>
      <ToolButton
        {...forwardedProps}
        aria-expanded={isMenuDisplayed}
        aria-haspopup="menu"
        onClick={({ currentTarget, detail }) => {
          const { bottom, left, right } = currentTarget.getBoundingClientRect();

          showItems(getItems(), {
            isFromKeyboard: detail === 0,
            width,
            x: side === 'left' ? left : right - width,
            y: bottom + GAP,
          });
        }}
      />
      {menuElement}
    </>
  );
};
