import { createMenu } from '@/platform/components/Menu/createMenu';
import { type MenuDescriptor } from '@/platform/components/Menu/useMenu';

/** The menus are out of the app. */
export const MENU_STYLE = {
  '--menu-radius': '1.2rem',
  '--menu-shadow': 'var(--sheet-shadow)',
  fontFamily: 'var(--sheet-font)',
  fontSize: '1.4rem',
  fontWeight: 450,
  MozOsxFontSmoothing: 'grayscale',
  WebkitFontSmoothing: 'antialiased',
};

export function createSheetMenu(
  ...args: Parameters<typeof createMenu>
): MenuDescriptor {
  return { ...createMenu(...args), style: MENU_STYLE };
}
