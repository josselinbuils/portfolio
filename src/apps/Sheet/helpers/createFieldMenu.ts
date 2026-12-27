import cn from 'classnames';

import menuClasses from '@/platform/components/Menu/lightMenu.module.css';
import {
  type MenuDescriptor,
  type MenuItemDescriptor,
} from '@/platform/components/Menu/useMenu';

import { MENU_STYLE } from './createSheetMenu';

const EDGE_MARGIN = 8;
const HEIGHT_MAX = 220;
const ITEM_HEIGHT = 28;

/** Values offered under a field, or above it when there is no room. */
export function createFieldMenu(
  items: MenuItemDescriptor[],
  { bottom, top }: Pick<DOMRect, 'bottom' | 'top'>,
  { left, width }: { left: number; width: number },
  className?: string,
): MenuDescriptor {
  const height = Math.min(items.length * ITEM_HEIGHT + EDGE_MARGIN, HEIGHT_MAX);

  return {
    className: cn(menuClasses.menu, className),
    enterWithTab: true,
    items,
    makeFirstItemActive: true,
    position: {
      x: Math.max(Math.min(left, window.innerWidth - width), EDGE_MARGIN),
      y:
        bottom + height > window.innerHeight && top > height
          ? top - height
          : bottom + 2,
    },
    style: { ...MENU_STYLE, '--menu-height': `${HEIGHT_MAX / 10}rem` },
  };
}
