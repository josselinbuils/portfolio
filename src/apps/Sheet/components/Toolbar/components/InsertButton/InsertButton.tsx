import { faPlus } from '@fortawesome/free-solid-svg-icons/faPlus';
import { type FunctionComponent } from 'preact';

import { useMenu } from '@/platform/components/Menu/useMenu';

import { createSheetMenu } from '../../../../helpers/createSheetMenu';
import { commitEditing } from '../../../../store/editingActions';
import { ToolButton } from '../ToolButton';
import { getInsertMenuItems } from './helpers/getInsertMenuItems';

export const InsertButton: FunctionComponent = () => {
  const { isMenuDisplayed, menuElement, showMenu } = useMenu();

  return (
    <>
      <ToolButton
        aria-expanded={isMenuDisplayed}
        aria-haspopup="menu"
        icon={faPlus}
        label="Insert"
        onClick={({ currentTarget }) => {
          const { bottom, left } = currentTarget.getBoundingClientRect();

          if (commitEditing()) {
            showMenu(
              createSheetMenu(getInsertMenuItems(), { x: left, y: bottom + 4 }),
            );
          }
        }}
      />
      {menuElement}
    </>
  );
};
