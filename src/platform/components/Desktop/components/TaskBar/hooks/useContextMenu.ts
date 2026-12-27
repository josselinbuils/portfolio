import { useRef } from 'preact/hooks';

// Android sends its contextmenu event before
const LONG_PRESS_MS = 600;

/** Opens a menu with a right click or a long press, for which iOS sends no contextmenu event. */
export function useContextMenu(openMenu: () => void, isMenuDisplayed: boolean) {
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancelLongPress = () => clearTimeout(timeoutRef.current);

  return {
    onContextMenu: (event: MouseEvent) => {
      event.preventDefault();
      cancelLongPress();
      openMenu();
    },
    // The bar scrolls
    onPointerCancel: cancelLongPress,
    onPointerDown: ({ pointerType }: PointerEvent) => {
      if (pointerType === 'touch') {
        timeoutRef.current = setTimeout(openMenu, LONG_PRESS_MS);
      }
    },
    onTouchEnd: (event: TouchEvent) => {
      cancelLongPress();

      // Otherwise the release closes the menu, or runs the task
      if (isMenuDisplayed) {
        event.preventDefault();
      }
    },
  };
}
