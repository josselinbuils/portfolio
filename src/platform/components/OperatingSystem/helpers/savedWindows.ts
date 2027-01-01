import { APP_DESCRIPTORS } from '@/platform/appDescriptors';
import { type WindowLayout } from '@/platform/components/Window/Window';
import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import {
  getAppDescriptor,
  getAvailableApps,
} from '@/platform/utils/getAppDescriptors';

const STORAGE_KEY = 'windows';

type SavedWindow = {
  appDescriptor: AppDescriptor;
  path: string;
  startLayout: WindowLayout;
};

type StoredWindow = Omit<SavedWindow, 'appDescriptor'> & { appName: string };

/** @returns From the bottom to the top, nothing unless the page is reloaded. */
export function loadWindows(): SavedWindow[] {
  const [navigation] = performance.getEntriesByType(
    'navigation',
  ) as PerformanceNavigationTiming[];

  if (!['back_forward', 'reload'].includes(navigation.type)) {
    return [];
  }

  try {
    const { address, windows } = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? '',
    ) as { address: string; windows: StoredWindow[] };

    // Another page of the tab may have saved its own windows since
    if (address !== getAddress()) {
      return [];
    }
    return windows.flatMap(({ appName, ...storedWindow }) => {
      const appDescriptor = getAppDescriptor(appName, APP_DESCRIPTORS);
      return appDescriptor ? { ...storedWindow, appDescriptor } : [];
    });
  } catch {
    // Nothing is stored, or the storage is not available
    return [];
  }
}

/** Opens windows from the bottom to the top, all under the active one. */
export async function restoreWindows(
  savedWindows: SavedWindow[],
): Promise<void> {
  const availableApps = getAvailableApps();
  const windows = savedWindows.filter(({ appDescriptor }) =>
    availableApps.includes(appDescriptor),
  );
  const modules = await Promise.all(
    windows.map(({ appDescriptor }) => appDescriptor.factory()),
  );
  const activeWindow = windowManager
    .getWindowInstances()
    .find(({ active }) => active);

  windows.forEach(({ appDescriptor, ...windowProps }, index) => {
    void windowManager.openApp(
      appDescriptor,
      windowProps,
      modules[index].default,
    );
  });

  if (activeWindow !== undefined) {
    windowManager.selectWindow(activeWindow.id);
  }
}

export function saveWindows(): void {
  const windows = windowManager
    .getWindowInstances()
    .toSorted((a, b) => a.zIndex - b.zIndex)
    .flatMap<StoredWindow>(({ appDescriptor, path, windowRef }) =>
      windowRef.current
        ? {
            appName: appDescriptor.name,
            path,
            startLayout: windowRef.current.getLayout(),
          }
        : [],
    );

  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ address: getAddress(), windows }),
    );
  } catch {
    // The storage is not available
  }
}

function getAddress(): string {
  return location.pathname + location.hash;
}
