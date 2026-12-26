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

  const worker = 'blob:null/5d1c7e0c-8f0b-4c55-9d0e-6f1c2a3b4c5d';

  it.each([
    [
      'Chrome, in a function',
      {
        stack: `ReferenceError: missing is not defined
    at f (eval at port.onmessage (${worker}:1:5170), <anonymous>:2:3)
    at eval (eval at port.onmessage (${worker}:1:5170), <anonymous>:5:1)
    at port.onmessage (${worker}:1:5170)`,
      },
      '2:3',
    ],
    [
      'Firefox, in a function',
      {
        columnNumber: 3,
        fileName: `${worker} line 176 > eval`,
        lineNumber: 2,
        stack: `f@${worker} line 176 > eval:2:3
@${worker} line 176 > eval:5:1
port.onmessage@${worker}:176:29
`,
      },
      '2:3',
    ],
    [
      'Firefox, in a promise',
      { stack: `wait/<@${worker} line 176 > eval:3:9\n` },
      '3:9',
    ],
    [
      'Firefox, in a function of the games',
      {
        fileName: worker,
        lineNumber: 103,
        stack: `createApi/functions[answerName]@${worker}:103:18
@${worker} line 176 > eval:6:13
answer@${worker}:77:15
`,
      },
      '6:13',
    ],
    [
      'Firefox, in an eval of the user',
      {
        stack: `anonymous@${worker} line 176 > eval line 2 > Function:3:8
@${worker} line 176 > eval:2:42
`,
      },
      '2:42',
    ],
    [
      'Safari, in a function',
      {
        column: 10,
        line: 2,
        stack: `f@\neval code@\neval@[native code]\n@${worker}:176:36`,
      },
      '2:10',
    ],
    ['Safari, in a promise', { column: 9, line: 3, stack: '@' }, '3:9'],
    [
      'Safari, in a function of the games',
      {
        column: 27,
        line: 103,
        sourceURL: worker,
        stack: `@${worker}:103:27\neval code@\neval@[native code]`,
      },
      undefined,
    ],
  ])('finds the position of an error of %s', (_, properties, position) => {
    expect(describeError(Object.assign(new Error('Oops'), properties))).toBe(
      `Oops${position ? `\n    at ${position}` : ''}`,
    );
  });
});
