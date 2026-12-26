import { beforeEach, describe, expect, it, vi } from 'vitest';

import { remember } from './remember';

describe('remember', () => {
  const ask = vi.fn<() => Promise<string>>();

  beforeEach(() => {
    vi.useFakeTimers();
    ask.mockReset().mockResolvedValue('answer');
  });

  it('asks again after a few minutes', async () => {
    await remember('time', ask);
    await expect(remember('time', ask)).resolves.toBe('answer');
    expect(ask).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(5 * 60_000);
    await remember('time', ask);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('asks again after a failure', async () => {
    ask.mockRejectedValueOnce(new Error('down'));

    await expect(remember('failure', ask)).rejects.toThrow('down');
    await expect(remember('failure', ask)).resolves.toBe('answer');
  });

  it('forgets the oldest answer when there are too many', async () => {
    await remember('oldest', ask);
    await Promise.all(
      Array.from({ length: 50 }, (_, index) => remember(`${index}`, ask)),
    );
    ask.mockClear();

    await remember('49', ask);
    expect(ask).not.toHaveBeenCalled();
    await remember('oldest', ask);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
