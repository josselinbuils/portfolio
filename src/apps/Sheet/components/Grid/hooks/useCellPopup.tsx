import { type JSX, type RefObject } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';

import { getActiveSheet, getSelection } from '../../../store/documentActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getFilterAt } from '../../../store/utils/filters';
import toolbarClasses from '../../Toolbar/Toolbar.module.css';
import { FilterPopup } from '../components/FilterPopup/FilterPopup';
import classes from '../Grid.module.css';

/** Button of the active cell, over the one that the grid draws, and what it opens. */
export function useCellPopup(buttonRef: RefObject<HTMLButtonElement | null>): {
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

  useEffect(() => {
    if (requestCount > 0) {
      buttonRef.current?.click();
    }
  }, [buttonRef, requestCount]);

  return {
    button: content && (
      <button
        aria-label="Sort and filter"
        className={classes.cellButton}
        popovertarget={id}
        ref={buttonRef}
        tabIndex={-1}
        title="Sort and filter"
        type="button"
      />
    ),
    openPopup: () => setRequestCount(requestCount + 1),
    popup: (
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
    ),
  };
}
