import { useEffect } from 'preact/hooks';

import { windowManager } from '@/platform/services/windowManager/windowManager';
import { getPageTitle } from '@/platform/utils/getPageTitle';

/** Gives the page the address and the title of the window on top. */
export function usePageAddress(): void {
  useEffect(() => {
    let isWindowOpen = false;

    return windowManager.windowInstancesSubject.subscribe((windowInstances) => {
      const topWindow = windowInstances
        .toSorted((a, b) => b.zIndex - a.zIndex)
        .at(0);

      // The page keeps its address until its app is open
      if (topWindow === undefined && !isWindowOpen) {
        return;
      }
      isWindowOpen = topWindow !== undefined;

      const path = topWindow?.path ?? '/';

      document.title = getPageTitle(
        path === '/' ? undefined : topWindow?.appDescriptor,
      );

      if (path !== location.pathname + location.hash) {
        history.replaceState(null, '', path);
      }
    });
  }, []);
}
