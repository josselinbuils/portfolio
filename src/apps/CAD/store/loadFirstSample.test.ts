import { afterEach, describe, expect, it, vi } from 'vitest';

import { serialiseDocument } from '../utils/savedDocument';
import { loadFirstSample } from './loadFirstSample';

function startServer(sampleIds: string[]) {
  const documents: Record<string, string> = {
    '/api/CAD/samples': JSON.stringify(sampleIds.map((id) => ({ id }))),
  };
  for (const id of sampleIds) {
    documents[`/api/CAD/samples/${id}/document`] = serialiseDocument({
      features: [],
      toggledIds: [id],
    });
  }
  vi.stubGlobal('fetch', async (url: string) =>
    Promise.resolve(new Response(documents[url])),
  );
}

describe('loadFirstSample', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gives the first one of the server', async () => {
    startServer(['a', 'b']);
    expect((await loadFirstSample())?.toggledIds).toEqual(['a']);
  });

  it('gives nothing when there is none or when the server is out of reach', async () => {
    startServer([]);
    expect(await loadFirstSample()).toBeUndefined();

    vi.stubGlobal('fetch', async () =>
      Promise.reject(new TypeError('Failed to fetch')),
    );
    expect(await loadFirstSample()).toBeUndefined();
  });
});
