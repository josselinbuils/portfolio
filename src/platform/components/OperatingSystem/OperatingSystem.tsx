import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import '../../global.css';
import { type AppDescriptor } from '../../interfaces/AppDescriptor';
import { windowManager } from '../../services/windowManager/windowManager';
import { getAppDescriptor } from '../../utils/getAppDescriptors';
import { getAppPath } from '../../utils/getAppPath';
import { Desktop } from '../Desktop/Desktop';
import { NotFound } from '../NotFound/NotFound';
import { type WindowComponent } from '../Window/WindowComponent';
import {
  loadWindows,
  restoreWindows,
  saveWindows,
} from './helpers/savedWindows';

export type DefaultApp = {
  appDescriptor: AppDescriptor;
  windowComponent: WindowComponent;
};

export type OperatingSystemProps = {
  defaultApp?: DefaultApp;
  lazyApp?: string;
};

let initialised = false;

export const OperatingSystem: FunctionComponent<OperatingSystemProps> = ({
  defaultApp,
  lazyApp,
}) => {
  const [savedWindows] = useState(() =>
    typeof window === 'undefined' ? [] : loadWindows(),
  );
  const [areWindowsOpen, setAreWindowsOpen] = useState(false);
  const hasDefaultApp = defaultApp !== undefined;

  if (hasDefaultApp && !initialised) {
    const { appDescriptor, windowComponent } = defaultApp;
    void windowManager.openApp(
      appDescriptor,
      // The address was its own, so it was on top
      { path: '/', startLayout: savedWindows.at(-1)?.startLayout },
      windowComponent,
    );
    // oxlint-disable-next-line react-hooks/globals
    initialised = true;
  }

  const lazyAppDescriptor = lazyApp && getAppDescriptor(lazyApp);

  useEffect(() => {
    const openWindows = async () => {
      if (savedWindows.length > 0) {
        await restoreWindows(
          hasDefaultApp ? savedWindows.slice(0, -1) : savedWindows,
        );
      } else if (lazyAppDescriptor) {
        await windowManager.openApp(lazyAppDescriptor, {
          path: getAppPath(lazyAppDescriptor) + location.hash,
          startLayout: { tile: 'full' },
        });
      }
      setAreWindowsOpen(true);
    };
    void openWindows();
  }, [hasDefaultApp, lazyAppDescriptor, savedWindows]);

  useEffect(() => {
    if (areWindowsOpen) {
      // Also sent when the page unloads
      document.addEventListener('visibilitychange', saveWindows);

      return () =>
        document.removeEventListener('visibilitychange', saveWindows);
    }
  }, [areWindowsOpen]);

  return lazyApp && !lazyAppDescriptor ? <NotFound /> : <Desktop />;
};
