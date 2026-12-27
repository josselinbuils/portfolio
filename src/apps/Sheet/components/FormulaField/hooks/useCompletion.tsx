import { type JSX, type RefObject } from 'preact';

import { MENU_WIDTH } from '@/platform/components/Menu/createMenu';
import { useMenu } from '@/platform/components/Menu/useMenu';

import { createFieldMenu } from '../../../helpers/createFieldMenu';
import { setEditing } from '../../../store/editingActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getTypedName } from '../../../store/utils/formulaText';
import classes from '../FormulaField.module.css';
import { getCompletions } from '../helpers/getCompletions';
import { getListCompletions } from '../helpers/getListCompletions';

const HELP_WIDTH = 428;

/** Lists the functions that start as the word at the caret, or the values that the cell accepts. */
export function useCompletion(
  inputRef: RefObject<HTMLTextAreaElement | null>,
): {
  complete: (text: string, caret: number) => void;
  completionElement: JSX.Element | null;
  isCompleting: boolean;
} {
  const { hideMenu, isMenuDisplayed, menuElement, showMenu } = useMenu();

  function complete(text: string, caret: number) {
    const typedName = getTypedName(text, caret);
    const listItems = getListCompletions(text);
    const items =
      listItems ??
      (typedName
        ? getCompletions(
            useSheetStore.getState().history.present.workbook,
            typedName.name,
          ).map(({ help, name, text: newText }) => ({
            onClick: () =>
              setEditing({
                caret: typedName.start + newText.length,
                text:
                  text.slice(0, typedName.start) + newText + text.slice(caret),
              }),
            title: (
              <>
                <strong>{name}</strong>
                {help}
              </>
            ),
          }))
        : []);

    if (items.length === 0 || !inputRef.current) {
      hideMenu();
      return;
    }
    const rect = inputRef.current.getBoundingClientRect();

    showMenu(
      createFieldMenu(
        items.map(({ onClick, title }) => ({
          onClick: () => {
            onClick();
            inputRef.current?.focus();
          },
          title,
        })),
        rect,
        { left: rect.left, width: listItems ? MENU_WIDTH : HELP_WIDTH },
        listItems ? undefined : classes.menu,
      ),
    );
  }

  return {
    complete,
    completionElement: menuElement,
    isCompleting: isMenuDisplayed,
  };
}
