import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFile } from '../../file/createFile';
import { writeZip } from '../../file/helpers/zip';

describe('storedDocuments', () => {
  let responses: Map<string, Response>;

  /** Each tab has its own code and its own session. */
  async function openTab(session = new Map<string, string>()) {
    vi.resetModules();
    const { loadStoredDocuments, storeDocument } =
      await import('./storedDocuments');

    /** What a function does in this tab. */
    async function run<T>(action: () => Promise<T>): Promise<T> {
      vi.stubGlobal('sessionStorage', {
        getItem: (key: string) => session.get(key) ?? null,
        setItem: (key: string, value: string) => session.set(key, value),
      });
      return action();
    }

    return {
      load: () => run(loadStoredDocuments),
      loadNames: async () =>
        (await run(loadStoredDocuments)).map(({ document }) => document.name),
      session,
      store: (
        file: Awaited<ReturnType<typeof createFile>>,
        name: string,
        isSaved = false,
      ) =>
        run(() =>
          storeDocument(file, Promise.resolve(writeZip(file.parts)), {
            isSaved,
            name,
          }),
        ),
    };
  }

  beforeEach(() => {
    responses = new Map();
    let time = 0;

    vi.spyOn(Date, 'now').mockImplementation(() => ++time);
    vi.stubGlobal('location', { href: 'http://localhost/' });
    vi.stubGlobal('caches', {
      open: () =>
        Promise.resolve({
          delete: (url: string) => Promise.resolve(responses.delete(url)),
          keys: () =>
            Promise.resolve([...responses.keys()].map((url) => ({ url }))),
          match: ({ url }: { url: string }) =>
            Promise.resolve(responses.get(url)?.clone()),
          put: (url: string, response: Response) =>
            Promise.resolve(void responses.set(url, response)),
        }),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps what was not saved when another file is opened', async () => {
    const { loadNames, store } = await openTab();
    const file = await createFile();

    await store(file, 'work');
    await store(file, 'work again');
    await store(await createFile(), 'saved', true);
    await store(await createFile(), 'last');

    expect(await loadNames()).toEqual(['work again', 'last']);
  });

  it('never replaces the document of another tab', async () => {
    const first = await openTab();
    await first.store(await createFile(), 'start');
    const [{ document }] = await first.load();
    const second = await openTab();
    const [{ document: sameDocument }] = await second.load();

    await first.store(document.file, 'first tab');
    await second.store(sameDocument.file, 'second tab');

    expect(await (await openTab(first.session)).loadNames()).toEqual([
      'second tab',
      'first tab',
    ]);
    expect(await (await openTab(second.session)).loadNames()).toEqual([
      'first tab',
      'second tab',
    ]);
  });

  it('forgets the oldest documents, first the ones that were saved', async () => {
    const { loadNames, store } = await openTab();

    for (const [index, isSaved] of [
      false,
      true,
      false,
      false,
      false,
    ].entries()) {
      await store(await createFile(), String(index), isSaved);
    }
    await store(await createFile(), '5');
    expect(await loadNames()).toEqual(['0', '2', '3', '4', '5']);

    await store(await createFile(), '6');
    expect(await loadNames()).toEqual(['2', '3', '4', '5', '6']);
  });
});
