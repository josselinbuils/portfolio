import { beforeEach, describe, expect, it, vi } from 'vitest';

import { startTap } from './startTap';

describe('startTap', () => {
  const onTap = vi.fn<() => void>();

  function createEvent(type: string, properties = {}): PointerEvent {
    const event = new Event(type);

    for (const [key, value] of Object.entries({
      clientX: 100,
      clientY: 100,
      isPrimary: true,
      pointerId: 1,
      pointerType: 'touch',
      timeStamp: 1000,
      ...properties,
    })) {
      Object.defineProperty(event, key, { value });
    }
    return event as PointerEvent;
  }

  /** The finger is lifted after the given events. */
  function touch(...events: PointerEvent[]): void {
    const downEvent = createEvent('pointerdown');
    startTap(downEvent, onTap);

    for (const event of [
      downEvent,
      ...events,
      createEvent('pointerup', { timeStamp: 1100 }),
    ]) {
      window.dispatchEvent(event);
    }
  }

  beforeEach(() => {
    onTap.mockClear();
    vi.stubGlobal('window', new EventTarget());
  });

  it('calls back once after a tap, even of a finger that trembles', () => {
    touch(createEvent('pointermove', { clientX: 104 }));
    window.dispatchEvent(createEvent('pointerup'));

    expect(onTap).toHaveBeenCalledOnce();
  });

  it.each([
    [
      'a drag, even back to its start',
      [
        createEvent('pointermove', { clientX: 130 }),
        createEvent('pointermove'),
      ],
    ],
    [
      'a pinch',
      [createEvent('pointerdown', { isPrimary: false, pointerId: 2 })],
    ],
    ['a long press', [createEvent('pointerup', { timeStamp: 1600 })]],
    ['a gesture of the browser', [createEvent('pointercancel')]],
  ])('ignores %s', (_, events) => {
    touch(...events);

    expect(onTap).not.toHaveBeenCalled();
  });

  it.each([{ pointerType: 'mouse' }, { isPrimary: false }])(
    'ignores a click and the other fingers: %o',
    (properties) => {
      startTap(createEvent('pointerdown', properties), onTap);
      window.dispatchEvent(createEvent('pointerup', properties));

      expect(onTap).not.toHaveBeenCalled();
    },
  );
});
