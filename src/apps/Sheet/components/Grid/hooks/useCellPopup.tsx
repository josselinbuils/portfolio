import { faCaretDown } from '@fortawesome/free-solid-svg-icons/faCaretDown';
import cn from 'classnames';
import { type JSX, type RefObject } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { MENU_WIDTH } from '@/platform/components/Menu/createMenu';
import { useMenu } from '@/platform/components/Menu/useMenu';

import { createFieldMenu } from '../../../helpers/createFieldMenu';
import {
  getActiveSheet,
  getSelection,
  showError,
} from '../../../store/documentActions';
import { chooseListItem } from '../../../store/editingActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getFilterAt } from '../../../store/utils/filters';
import { getListItems, getValidation } from '../../../store/validations';
import toolbarClasses from '../../Toolbar/Toolbar.module.css';
import { FilterPopup } from '../components/FilterPopup/FilterPopup';
import classes from '../Grid.module.css';

/** Beyond, the values are found by typing. */
const ITEMS_MAX = 500;

/** Button of the active cell, over the one that the grid draws, and what it opens. */
export function useCellPopup(
  buttonRef: RefObject<HTMLButtonElement | null>,
  /** Field that receives the keys, over the active cell. */
  inputRef: RefObject<HTMLElement | null>,
  onDone: () => void,
): {
  button: JSX.Element | undefined;
  /** Once the cell that was just selected has its button. */
  openPopup: () => void;
  popup: JSX.Element;
} {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [requestCount, setRequestCount] = useState(0);
  const { active } = useSheetStore(getSelection);
  const sheet = useSheetStore(getActiveSheet);
  const workbook = useSheetStore((state) => state.history.present.workbook);
  const content = getFilterAt(workbook, sheet, active);
  const { hasArrow, type } = getValidation(sheet, active)?.rule ?? {};
  const { hideMenu, menuElement, showMenu } = useMenu();
  const isEditing = useSheetStore(({ editing }) => editing !== undefined);

  useEffect(() => {
    if (requestCount > 0) {
      buttonRef.current?.click();
    }
  }, [buttonRef, requestCount]);

  // What is typed has its own menu
  useEffect(() => {
    if (isEditing) {
      hideMenu();
    }
  }, [hideMenu, isEditing]);

  function showList(button: HTMLButtonElement) {
    const items = getListItems(workbook, sheet, active) ?? [];
    const rect = button.getBoundingClientRect();
    const { left } = (inputRef.current ?? button).getBoundingClientRect();

    if (items.length === 0) {
      showError('This list has no value.');
      return;
    }
    showMenu(
      createFieldMenu(
        items.slice(0, ITEMS_MAX).map((item) => ({
          onClick: () => {
            chooseListItem(item);
            onDone();
          },
          title: item.text,
        })),
        rect,
        { left, width: MENU_WIDTH },
      ),
    );
  }

  return {
    button: content ? (
      <button
        aria-label="Sort and filter"
        className={classes.cellButton}
        popovertarget={id}
        ref={buttonRef}
        tabIndex={-1}
        title="Sort and filter"
        type="button"
      />
    ) : type === 'list' && hasArrow ? (
      <button
        aria-haspopup="menu"
        aria-label="Choose a value"
        className={cn(classes.cellButton, classes.listButton)}
        onClick={({ currentTarget }) => showList(currentTarget)}
        onMouseDown={(event) => event.preventDefault()}
        ref={buttonRef}
        tabIndex={-1}
        title="Choose a value"
        type="button"
      >
        <FontAwesomeIcon icon={faCaretDown} />
      </button>
    ) : undefined,
    openPopup: () => setRequestCount(requestCount + 1),
    popup: (
      <>
        {menuElement}
        <div
          aria-label="Sort and filter"
          className={toolbarClasses.popover}
          id={id}
          onToggle={({ newState }) => setIsOpen(newState === 'open')}
          popover="auto"
          role="dialog"
        >
          {isOpen && content && (
            <FilterPopup
              {...content}
              onClose={() => document.getElementById(id)?.hidePopover()}
            />
          )}
        </div>
      </>
    ),
  };
}
