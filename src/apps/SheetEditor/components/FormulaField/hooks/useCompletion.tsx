import cn from 'classnames';
import { type JSX, type RefObject } from 'preact';

import menuClasses from '@/platform/components/Menu/lightMenu.module.css';
import { useMenu } from '@/platform/components/Menu/useMenu';

import { MENU_STYLE } from '../../../helpers/createSheetMenu';
import { setEditing } from '../../../store/editingActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getTypedName } from '../../../store/utils/formulaText';
import classes from '../FormulaField.module.css';
import { getCompletions } from '../helpers/getCompletions';

const EDGE_MARGIN = 8;
const MENU_HEIGHT = 220;
const MENU_WIDTH = 428;

/** Lists the functions that start as the word at the caret. */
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
    const completions = typedName
      ? getCompletions(
          useSheetStore.getState().history.present.workbook,
          typedName.name,
        )
      : [];

    if (!typedName || completions.length === 0 || !inputRef.current) {
      hideMenu();
      return;
    }
    const { bottom, left, top } = inputRef.current.getBoundingClientRect();

    showMenu({
      className: cn(menuClasses.menu, classes.menu),
      enterWithTab: true,
      items: completions.map(({ help, name, text: newText }) => ({
        onClick: () => {
          setEditing({
            caret: typedName.start + newText.length,
            text: text.slice(0, typedName.start) + newText + text.slice(caret),
          });
          inputRef.current?.focus();
        },
        title: (
          <>
            <strong>{name}</strong>
            {help}
          </>
        ),
      })),
      makeFirstItemActive: true,
      position: {
        x: Math.max(
          Math.min(left, window.innerWidth - MENU_WIDTH),
          EDGE_MARGIN,
        ),
        y:
          bottom + MENU_HEIGHT > window.innerHeight && top > MENU_HEIGHT
            ? top - MENU_HEIGHT
            : bottom + 2,
      },
      style: MENU_STYLE,
    });
  }

  return {
    complete,
    completionElement: menuElement,
    isCompleting: isMenuDisplayed,
  };
}
