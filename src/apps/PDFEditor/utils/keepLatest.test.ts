import { describe, expect, it } from 'vitest';

import { keepLatest } from './keepLatest';

describe('keepLatest', () => {
  it('skips the calls that are replaced before they start', async () => {
    const done: number[] = [];
    const run = keepLatest(async (value: number) => {
      await Promise.resolve();
      done.push(value);
    });

    await Promise.all([run(1), run(2), run(3)]);
    expect(done).toEqual([1, 3]);

    await run(4);
    expect(done).toEqual([1, 3, 4]);
  });

  it('goes on after an error', async () => {
    const run = keepLatest(async (value: number) => {
      await Promise.resolve();

      if (value === 1) {
        throw new Error('Refused.');
      }
    });

    await expect(run(1)).rejects.toThrow('Refused.');
    await expect(run(2)).resolves.toBeUndefined();
  });
});
