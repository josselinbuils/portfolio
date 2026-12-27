import { type JSX } from 'preact';

import { useMenu } from '@/platform/components/Menu/useMenu';
import {
  isMacOs,
  makeKeysHumanReadable,
  normaliseKeys,
} from '@/platform/utils/keys';

import { usePDFApp } from '../../store/PDFApp';
import classes from './AppMenu.module.css';

export type AppMenuItem = {
  /** Under a line. */
  isApart?: boolean;
  /** Shortcut, as in useKeyMap. */
  keys?: string;
  label: string;
  onClick: () => void;
};

type AppMenuOptions = {
  isFromKeyboard?: boolean;
  /** In pixels. */
  width: number;
  x: number;
  y: number;
};

const ITEM_HEIGHT = 29;
const LINE_HEIGHT = 9;
const MARGIN = 8;
const PADDING = 5;

export function formatKeys(keys: string): string {
  const text = makeKeysHumanReadable(normaliseKeys(keys));

  return isMacOs()
    ? text.replace('Cmd+Shift+', '⇧⌘').replace('Cmd+', '⌘')
    : text;
}

/** The page takes the focus back from the menu. */
export function useAppMenu(): {
  isMenuDisplayed: boolean;
  menuElement: JSX.Element | null;
  showItems: (items: AppMenuItem[], options: AppMenuOptions) => void;
} {
  const app = usePDFApp();
  const { isMenuDisplayed, menuElement, showMenu } = useMenu();

  return {
    isMenuDisplayed,
    menuElement,
    showItems: (items, { isFromKeyboard = false, width, x, y }) => {
      const lineCount = items.filter(({ isApart }) => isApart).length;
      const height =
        items.length * ITEM_HEIGHT + lineCount * LINE_HEIGHT + 2 * PADDING;

      showMenu({
        className: classes.menu,
        items: items.map(({ isApart = false, keys, label, onClick }) => ({
          onClick: () => {
            app.viewer.current?.focus();
            onClick();
          },
          title: (
            <span className={classes.title} data-apart={isApart}>
              {label}
              {keys && <kbd>{formatKeys(keys)}</kbd>}
            </span>
          ),
        })),
        makeFirstItemActive: isFromKeyboard,
        position: {
          x: keepInside(x, width, window.innerWidth),
          y: keepInside(y, height, window.innerHeight),
        },
        style: { width: `${width / 10}rem` },
      });
    },
  };
}

function keepInside(start: number, size: number, end: number): number {
  return Math.max(Math.min(start, end - size - MARGIN), MARGIN);
}
