import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Window } from '@/platform/components/Window/Window';
import { type WindowInstance } from '@/platform/services/windowManager/WindowInstance';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import { getAppDescriptor } from '@/platform/utils/getAppDescriptors';

import { loadWindows, saveWindows } from './savedWindows';

describe('savedWindows', () => {
  const startLayout = {
    box: { height: 500, left: 40, top: 20, width: 900 },
    minimized: false,
  };

  function mockInstance(appName: string, path: string, zIndex: number) {
    return {
      appDescriptor: getAppDescriptor(appName) ?? { name: appName },
      path,
      windowRef: {
        current: { getLayout: () => startLayout } as unknown as Window,
      },
      zIndex,
    } as WindowInstance;
  }

  function mockPage(address: string, type: NavigationTimingType) {
    const { hash, pathname } = new URL(address, 'https://test.dev');

    vi.stubGlobal('location', { hash, pathname });
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
      { type } as PerformanceNavigationTiming,
    ]);
  }

  beforeEach(() => {
    const storage = new Map<string, string>();

    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    vi.spyOn(windowManager, 'getWindowInstances').mockReturnValue([
      mockInstance('Minitel', '/app/Minitel#hn', 3),
      mockInstance('Terminal', '/', 1),
      mockInstance('Removed', '/app/Removed', 2),
    ]);
    mockPage('/app/Minitel#hn', 'navigate');
    saveWindows();
  });

  it.each(['back_forward', 'reload'] as const)(
    'gives the windows back from the bottom to the top after a %s',
    (type) => {
      mockPage('/app/Minitel#hn', type);

      expect(loadWindows()).toEqual([
        { appDescriptor: getAppDescriptor('Terminal'), path: '/', startLayout },
        {
          appDescriptor: getAppDescriptor('Minitel'),
          path: '/app/Minitel#hn',
          startLayout,
        },
      ]);
    },
  );

  it('gives nothing to a page opened by a link', () => {
    expect(loadWindows()).toEqual([]);
  });

  it('gives nothing to another page of the tab', () => {
    mockPage('/app/CAD', 'back_forward');

    expect(loadWindows()).toEqual([]);
  });

  it('gives nothing without any saved window', () => {
    sessionStorage.setItem('windows', '');
    mockPage('/app/Minitel#hn', 'reload');

    expect(loadWindows()).toEqual([]);
  });
});
