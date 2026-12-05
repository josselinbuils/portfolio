import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { throttle } from './throttle';

describe('throttle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('calls the function once per delay with the latest arguments', () => {
    const func = vi.fn<(value: unknown) => void>();
    const throttled = throttle(func, 100);

    throttled(1);
    throttled(2);
    throttled(3);
    expect(func).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(func).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('waits for the delay since the last call before calling again', () => {
    const func = vi.fn<(value: unknown) => void>();
    const throttled = throttle(func, 100);

    vi.advanceTimersByTime(100);
    throttled('a');
    vi.advanceTimersByTime(0);
    expect(func).toHaveBeenCalledExactlyOnceWith('a');

    throttled('b');
    vi.advanceTimersByTime(99);
    expect(func).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(func).toHaveBeenLastCalledWith('b');
  });
});
