import { describe, expect, it } from 'vitest';

import { describeError, describeValue } from './describeLog';

describe('describeLog', () => {
  const loop: Record<string, unknown> = { name: 'loop' };
  loop.self = loop;
  const list: unknown[] = [1];
  list.push(list);

  it.each([
    [
      { a: undefined, b: [null, 1n], c: () => 1 },
      '{"a":undefined,"b":[null,1],"c":ƒ}',
    ],
    [new Map([['a', { b: 'c\nd' }]]), 'Map(1) {"a" => {"b":"c↵d"}}'],
    [new Set([1, 'two']), 'Set(2) {1,"two"}'],
    [loop, '{"name":"loop","self":[Circular]}'],
    [Object.create(null), '{}'],
    [new Error('oops'), 'Error: oops'],
  ])('describes the object %#', (value, text) => {
    expect(describeValue(value)).toEqual({ text });
  });

  it('describes a list which is in itself', () => {
    expect(describeValue(list)).toEqual([
      { code: '1' },
      { text: '[Circular]' },
    ]);
  });

  it('describes the values of an error', () => {
    expect(describeError('Failed:', new Error('oops'), loop, 1)).toBe(
      'Failed: oops {"name":"loop","self":[Circular]} 1',
    );
  });
});
