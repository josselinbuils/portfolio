import {
  type MenuDescriptor,
  type MenuItemDescriptor,
} from '@/platform/components/Menu/useMenu';

import classes from './Menu.module.css';

const ITEM_HEIGHT = 28;
const MARGIN = 48;
export const MENU_WIDTH = 210;

/** Kept inside the page. */
export function createMenu(
  items: MenuItemDescriptor[],
  position: { x: number; y: number },
): MenuDescriptor {
  return {
    className: classes.menu,
    items,
    position: {
      x: keepInside(position.x, MENU_WIDTH, window.innerWidth),
      y: keepInside(
        position.y,
        items.length * ITEM_HEIGHT + MARGIN,
        window.innerHeight,
      ),
    },
  };
}

/** Title of an item with a line above it. */
export function separate(title: string) {
  return <span className={classes.separated}>{title}</span>;
}

function keepInside(start: number, size: number, end: number): number {
  return Math.max(Math.min(start, end - size), 0);
}
