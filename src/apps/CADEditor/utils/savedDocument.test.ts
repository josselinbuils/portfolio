import { afterEach, describe, expect, it, vi } from 'vitest';

import { SAMPLE_FEATURES } from '../store/sampleFeatures';
import {
  loadDocument,
  parseDocument,
  saveDocument,
  serialiseDocument,
} from './savedDocument';

describe('savedDocument', () => {
  it('restores what was serialised', () => {
    const savedDocument = {
      draft: SAMPLE_FEATURES[0],
      features: SAMPLE_FEATURES,
      toggledIds: [SAMPLE_FEATURES[0].id],
    };
    expect(parseDocument(serialiseDocument(savedDocument))).toEqual(
      savedDocument,
    );
  });

  it.each([
    ['another version', { features: [], toggledIds: [], version: 0 }],
    ['no features', { toggledIds: [], version: 1 }],
    [
      'an unknown feature',
      { features: [{ type: 'loft' }], toggledIds: [], version: 1 },
    ],
  ])('ignores a document with %s', (_, content) => {
    expect(parseDocument(JSON.stringify(content))).toBeUndefined();
  });

  describe('in the browser', () => {
    const small = { draft: undefined, features: [], toggledIds: [] };
    const large = { ...small, toggledIds: ['a'.repeat(1000)] };

    function stubStorages(): void {
      const items = new Map<string, string>();
      const responses = new Map<string, Response>();

      vi.stubGlobal('localStorage', {
        getItem: (key: string) => items.get(key) ?? null,
        removeItem: (key: string) => items.delete(key),
        setItem: (key: string, value: string) => {
          if (value.length > 1000) {
            throw new Error('Full');
          }
          items.set(key, value);
        },
      });
      vi.stubGlobal('caches', {
        match: (url: string) => Promise.resolve(responses.get(url)?.clone()),
        open: () =>
          Promise.resolve({
            put: (url: string, response: Response) =>
              Promise.resolve(responses.set(url, response)),
          }),
      });
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('keeps the documents too large for the local storage', async () => {
      stubStorages();
      await saveDocument(small);
      await saveDocument(large);

      expect(await loadDocument()).toEqual(large);
    });

    it('keeps the last document when it changes during a write', async () => {
      stubStorages();
      const write = saveDocument(large);
      await saveDocument(small);
      await write;

      expect(await loadDocument()).toEqual(small);
    });
  });
});
