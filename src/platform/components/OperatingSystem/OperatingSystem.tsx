import { type FunctionComponent } from 'preact';
import { Suspense } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';

import '../../global.css';
import { APP_DESCRIPTORS } from '../../appDescriptors';
import { type AppDescriptor } from '../../interfaces/AppDescriptor';
import {
  isOwnerBrowser,
  loadSession,
  signIn,
  useSessionStore,
} from '../../services/session';
import { windowManager } from '../../services/windowManager/windowManager';
import { getAppDescriptor } from '../../utils/getAppDescriptors';
import { getAppPath } from '../../utils/getAppPath';
import { lazy } from '../../utils/lazy';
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

const SignInDialog = lazy(
  async () => (await import('../SignInDialog/SignInDialog')).SignInDialog,
);

let initialised = false;

export const OperatingSystem: FunctionComponent<OperatingSystemProps> = ({
  defaultApp,
  lazyApp,
}) => {
  const [savedWindows] = useState(() =>
    typeof window === 'undefined' ? [] : loadWindows(),
  );
  const [areWindowsOpen, setAreWindowsOpen] = useState(false);
  const [page, setPage] = useState<'desktop' | 'notFound' | 'signIn'>(() =>
    lazyApp !== undefined && !getAppDescriptor(lazyApp) && !isOwnerBrowser()
      ? 'notFound'
      : 'desktop',
  );
  const { isSignedIn } = useSessionStore();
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

  useEffect(() => {
    if (page !== 'desktop') {
      return;
    }
    const openWindows = async () => {
      // The private apps depend on it
      await loadSession();
      const lazyAppDescriptor = lazyApp && getAppDescriptor(lazyApp);

      if (lazyApp && !lazyAppDescriptor) {
        setPage(
          isOwnerBrowser() && getAppDescriptor(lazyApp, APP_DESCRIPTORS)
            ? 'signIn'
            : 'notFound',
        );
        return;
      }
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
  }, [hasDefaultApp, lazyApp, page, savedWindows]);

  useEffect(() => {
    if (areWindowsOpen) {
      // Also sent when the page unloads
      document.addEventListener('visibilitychange', saveWindows);

      return () =>
        document.removeEventListener('visibilitychange', saveWindows);
    }
  }, [areWindowsOpen]);

  useEffect(() => {
    if (!isSignedIn) {
      windowManager
        .getWindowInstances()
        .filter(({ appDescriptor }) => appDescriptor.isPrivate)
        .forEach(({ windowRef }) => windowRef.current?.close());
    }
  }, [isSignedIn]);

  if (page === 'notFound') {
    return <NotFound />;
  }
  return (
    <>
      <Desktop />
      {page === 'signIn' && (
        <Suspense fallback={null}>
          <SignInDialog
            note="This app is private."
            onClose={() => {
              location.href = '/';
            }}
            signIn={async (password, isRemembered) => {
              await signIn(password, isRemembered);
              setPage('desktop');
            }}
          />
        </Suspense>
      )}
    </>
  );
};
