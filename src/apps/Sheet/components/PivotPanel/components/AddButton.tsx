import { faPlus } from '@fortawesome/free-solid-svg-icons/faPlus';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useMenu } from '@/platform/components/Menu/useMenu';

import { createSheetMenu } from '../../../helpers/createSheetMenu';

export type AddButtonProps = {
  label: string;
  /** Columns that can be added. */
  names: readonly string[];
  onAdd: (name: string) => void;
};

export const AddButton: FunctionComponent<AddButtonProps> = ({
  label,
  names,
  onAdd,
}) => {
  const { isMenuDisplayed, menuElement, showMenu } = useMenu();

  return (
    <>
      <button
        aria-expanded={isMenuDisplayed}
        aria-haspopup="menu"
        aria-label={label}
        disabled={names.length === 0}
        onClick={({ currentTarget }) => {
          const { bottom, right } = currentTarget.getBoundingClientRect();

          showMenu(
            createSheetMenu(
              names.map((name) => ({
                onClick: () => onAdd(name),
                title: name,
              })),
              { x: right, y: bottom + 4 },
            ),
          );
        }}
        title={label}
        type="button"
      >
        <FontAwesomeIcon icon={faPlus} />
      </button>
      {menuElement}
    </>
  );
};
