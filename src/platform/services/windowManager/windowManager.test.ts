import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Window } from '@/platform/components/Window/Window';
import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

import { windowManager } from './windowManager';

describe('windowManager', () => {
  const instances = () => windowManager.getWindowInstances();
  const activeIds = () =>
    instances()
      .filter(({ active }) => active)
      .map(({ id }) => id);

  async function openWindows(count: number): Promise<number[]> {
    for (let i = 0; i < count; i++) {
      await windowManager.openApp({} as AppDescriptor, {}, () => null);
      instances().at(-1)!.windowRef.current = {
        focus: vi.fn<() => void>(),
        hide: vi.fn<() => void>(),
        visible: true,
      } as unknown as Window;
    }
    return instances().map(({ id }) => id);
  }

  afterEach(() => {
    [...instances()].forEach(({ id }) => windowManager.closeWindow(id));
  });

  it('selects the window below the one that closes', async () => {
    const [first, second, third] = await openWindows(3);
    windowManager.selectWindow(first);

    windowManager.closeWindow(first);

    expect(activeIds()).toEqual([third]);
    windowManager.closeWindow(second);
    expect(activeIds()).toEqual([third]);
  });

  it('selects the visible window below the one that hides', async () => {
    const [first, second, third] = await openWindows(3);
    const hidden = instances()[1].windowRef.current!;
    hidden.visible = false;

    windowManager.hideWindow(third);

    expect(activeIds()).toEqual([first]);
    windowManager.hideWindow(first);
    expect(activeIds()).not.toContain(second);
  });
});
