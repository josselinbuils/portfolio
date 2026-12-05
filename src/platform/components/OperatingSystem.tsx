import { type FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';

import '../global.css';
import { type AppDescriptor } from '../interfaces/AppDescriptor';
import { windowManager } from '../services/windowManager/windowManager';
import { getAppDescriptors } from '../utils/getAppDescriptors';
import { Desktop } from './Desktop/Desktop';
import { type WindowComponent } from './Window/WindowComponent';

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
  if (defaultApp !== undefined && !initialised) {
    const { appDescriptor, windowComponent } = defaultApp;
    void windowManager.openApp(appDescriptor, undefined, windowComponent);
    // oxlint-disable-next-line react-hooks/globals
    initialised = true;
  }

  useEffect(() => {
    if (lazyApp !== undefined) {
      const appDescriptors = getAppDescriptors();
      const appName = lazyApp.toLowerCase();

      if (Object.hasOwn(appDescriptors, appName)) {
        void windowManager.openApp(appDescriptors[appName], {
          startMaximized: true,
        });
      }
    }
  }, [lazyApp]);

  return <Desktop />;
};
