import { type Request } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getThumbnail } from './getThumbnail';

describe('getThumbnail', () => {
  function request(url: unknown) {
    return { query: { url } } as unknown as Request;
  }

  function stubFetch(body: string, headers: Record<string, string>) {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(body, { headers })),
    );

    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gives the image as a data URL', async () => {
    stubFetch('abc', { 'content-type': 'image/webp' });

    await expect(
      getThumbnail(request('https://preview.redd.it/a.jpg?s=1')),
    ).resolves.toBe('data:image/webp;base64,YWJj');
  });

  it.each([
    undefined,
    'file:///etc/passwd',
    'http://preview.redd.it/a.jpg',
    'https://preview.redd.it.evil.com/a.jpg',
    'https://preview.redd.it@localhost/a.jpg',
    'https://preview.redd.it:8080/a.jpg',
  ])('refuses %s', async (url) => {
    const fetchMock = stubFetch('', {});

    await expect(getThumbnail(request(url))).rejects.toMatchObject({
      status: 400,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses what is not an image', async () => {
    stubFetch('<html>', { 'content-type': 'text/html' });

    await expect(
      getThumbnail(request('https://preview.redd.it/a')),
    ).rejects.toMatchObject({ status: 404 });
  });
});
