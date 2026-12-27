import { describe, expect, it, vi } from 'vitest';

import { createMemory } from './createMemory';

describe('createMemory', () => {
  const setup = () => {
    const free = vi.fn<(pointer: number) => void>();
    const memory = new WebAssembly.Memory({ initial: 1 });
    let address = 0;
    const malloc = vi.fn<() => number>(() => (address += 256));
    return { free, malloc, memory, ...createMemory({ free, malloc, memory }) };
  };

  it('frees what it takes, even on an error', () => {
    const { free, withMemory } = setup();

    expect(() =>
      withMemory((allocator) => {
        allocator.empty(10);
        allocator.utf8('text');
        throw new Error('Refused');
      }),
    ).toThrow('Refused');
    expect(free).toHaveBeenCalledTimes(2);
  });

  it('tells that no memory is left', () => {
    const { malloc, withMemory } = setup();
    malloc.mockReturnValue(0);

    expect(() => withMemory((allocator) => allocator.empty(10))).toThrow(
      'This file needs more memory than the app can use.',
    );
  });

  it('writes and reads texts', () => {
    const { memory, readText, withMemory } = setup();
    const text = 'Été 🌞';
    const size = (text.length + 1) * 2;

    withMemory((allocator) => {
      const pointer = allocator.utf16(text);
      const copy = (buffer: number) => {
        new Uint8Array(memory.buffer).copyWithin(
          buffer,
          pointer,
          pointer + size,
        );
        return size;
      };
      expect(readText('utf-16le', copy)).toBe(text);
    });
  });
});
