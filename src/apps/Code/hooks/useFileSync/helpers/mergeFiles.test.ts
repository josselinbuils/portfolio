import { describe, expect, it } from 'vitest';

import { type StoredFile } from '../../../utils/fileSaver';
import { mergeFiles } from './mergeFiles';

describe('mergeFiles', () => {
  const toFiles = (contents: Record<string, string>): StoredFile[] =>
    Object.entries(contents).map(([name, content]) => ({
      content,
      language: 'typescript',
      name,
      shared: false,
    }));
  const merge = (...versions: Record<string, string>[]) => {
    const [base, local, remote] = versions.map(toFiles);

    return Object.fromEntries(
      mergeFiles(base, local, remote).map(({ content, name }) => [
        name,
        content,
      ]),
    );
  };

  it.each([
    ['keeps what did not change', { a: '1' }, { a: '1' }, { a: '1' }],
    ['takes what changed here', { a: '1' }, { a: '2' }, { a: '1' }, { a: '2' }],
    ['takes what changed there', { a: '1' }, { a: '1' }, { a: '2' }],
    ['keeps the same change once', { a: '1' }, { a: '2' }, { a: '2' }],
    ['adds the files of both', {}, { b: '1' }, { c: '1' }, { b: '1', c: '1' }],
    ['removes what was closed here', { a: '1' }, {}, { a: '1' }, {}],
    ['removes what was closed there', { a: '1' }, { a: '1' }, {}],
    [
      'keeps what changed here over a removal',
      { a: '1' },
      { a: '2' },
      {},
      { a: '2' },
    ],
    ['keeps what changed there over a removal', { a: '1' }, {}, { a: '2' }],
    ['does not keep an empty file twice', {}, { a: '' }, { a: '1' }],
  ] as const)('%s', (_, base, local, remote, result = remote) => {
    expect(merge(base, local, remote)).toEqual(result);
  });

  it('keeps both changes of a file, the local one under a free name', () => {
    expect(
      merge(
        { 'a.ts': '1' },
        { 'a-2.ts': 'other', 'a.ts': 'here' },
        { 'a.ts': 'there' },
      ),
    ).toEqual({ 'a-2.ts': 'other', 'a-3.ts': 'here', 'a.ts': 'there' });
  });
});
