import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fileSaver, restoreFiles } from './fileSaver';

describe('fileSaver', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      removeItem: (key: string) => storage.delete(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    });
  });

  it('stores nothing until a file is changed', () => {
    fileSaver.saveFiles(fileSaver.loadFiles());

    expect(storage.size).toBe(0);
  });

  it('gives back the changed files, the default ones being first', () => {
    const files = fileSaver.loadFiles();
    const added = { ...files[3], name: 'local1.ts' };

    files[1].content = '';
    fileSaver.saveFiles([added, ...files]);

    expect(fileSaver.loadFiles()).toEqual([...files, added]);
    expect(fileSaver.defaultFiles[1].content).not.toBe('');
  });

  it('restores copies, so that editing them keeps the given ones', () => {
    const stored = ['a.ts', 'local.ts'].map((name) => ({
      content: 'synced',
      language: 'typescript' as const,
      name,
      shared: false,
    }));

    for (const file of restoreFiles(stored)) {
      file.content = 'typed';
    }
    expect(stored.map(({ content }) => content)).toEqual(['synced', 'synced']);
  });
});
