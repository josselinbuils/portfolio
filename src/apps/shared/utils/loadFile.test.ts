import { afterEach, describe, expect, it, vi } from 'vitest';

import { DownloadError, loadFile } from './loadFile';

describe('loadFile', () => {
  const file = {
    bytes: 5,
    sha256: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    url: 'https://models.test/hello.onnx',
  };

  function stubServer(content: string) {
    const cache = new Map<string, Response>();

    vi.stubGlobal('caches', {
      open: () =>
        Promise.resolve({
          match: (url: string) => Promise.resolve(cache.get(url)?.clone()),
          put: (url: string, response: Response) =>
            Promise.resolve(cache.set(url, response)),
        }),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn<() => Promise<Response>>(() =>
        Promise.resolve(new Response(content)),
      ),
    );
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('downloads a file once', async () => {
    const onProgress = vi.fn<(bytes: number) => void>();

    stubServer('hello');
    await loadFile(file, 'files', onProgress);

    expect(
      new TextDecoder().decode(await loadFile(file, 'files', onProgress)),
    ).toBe('hello');
    expect(fetch).toHaveBeenCalledOnce();
    expect(onProgress).toHaveBeenCalledExactlyOnceWith(5);
  });

  it.each(['jello', 'hell', 'hello!'])(
    'refuses and does not keep an unexpected content: %s',
    async (content) => {
      stubServer(content);

      await expect(loadFile(file, 'files', vi.fn())).rejects.toThrow(
        DownloadError,
      );
      await expect(loadFile(file, 'files', vi.fn())).rejects.toThrow(
        DownloadError,
      );
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );
});
