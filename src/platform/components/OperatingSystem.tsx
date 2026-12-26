import { type FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';

import '../global.css';
import { type AppDescriptor } from '../interfaces/AppDescriptor';
import { windowManager } from '../services/windowManager/windowManager';
import { getAppDescriptor } from '../utils/getAppDescriptors';
import { getAppPath } from '../utils/getAppPath';
import { Desktop } from './Desktop/Desktop';
import { NotFound } from './NotFound/NotFound';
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
    void windowManager.openApp(appDescriptor, { path: '/' }, windowComponent);
    // oxlint-disable-next-line react-hooks/globals
    initialised = true;
  }

  const lazyAppDescriptor = lazyApp && getAppDescriptor(lazyApp);

  useEffect(() => {
    if (lazyAppDescriptor) {
      void windowManager.openApp(lazyAppDescriptor, {
        path: getAppPath(lazyAppDescriptor) + location.hash,
        startMaximized: true,
      });
    }
  }, [lazyAppDescriptor]);

  return lazyApp && !lazyAppDescriptor ? <NotFound /> : <Desktop />;
};
