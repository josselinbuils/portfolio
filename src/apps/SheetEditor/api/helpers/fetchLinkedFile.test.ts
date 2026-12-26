import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchLinkedFile } from './fetchLinkedFile';

describe('fetchLinkedFile', () => {
  const LINK = 'https://1drv.ms/x/c/1/abc?e=1';
  const PRIVATE = 'This file is private.';
  const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]);

  const fetchMock = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  function answer(...responses: Response[]) {
    responses.forEach((response) => fetchMock.mockResolvedValueOnce(response));
  }

  function createRedirect(location: string, cookies: string[] = []) {
    return new Response(null, {
      headers: [
        ['location', location],
        ...cookies.map((cookie): [string, string] => ['set-cookie', cookie]),
      ],
      status: 302,
    });
  }

  async function open(link = LINK, signal = new AbortController().signal) {
    return fetchLinkedFile(link, signal);
  }

  it('follows the redirections with the cookies of each host', async () => {
    answer(
      createRedirect('https://onedrive.live.com/a', ['first=1; path=/']),
      createRedirect('/b', ['FedAuth=x=y; HttpOnly', 'other=2']),
      createRedirect('https://my.microsoftpersonalcontent.com/c'),
      new Response(ZIP, {
        headers: {
          'content-disposition': `attachment; filename="a.xlsx"; filename*=UTF-8''%C3%A9t%C3%A9.xlsx`,
        },
      }),
    );

    await expect(open()).resolves.toEqual({ data: ZIP, name: 'été.xlsx' });
    expect(
      fetchMock.mock.calls.map(([url, { headers }]) => [
        url.href,
        new Headers(headers).get('cookie'),
      ]),
    ).toEqual([
      ['https://1drv.ms/x/c/1/abc?e=1&download=1', null],
      ['https://onedrive.live.com/a', null],
      ['https://onedrive.live.com/b', 'FedAuth=x=y; other=2'],
      ['https://my.microsoftpersonalcontent.com/c', null],
    ]);
  });

  it('takes the name of the address if there is no other one', async () => {
    const response = new Response(ZIP);

    Object.defineProperty(response, 'url', {
      value: 'https://onedrive.live.com/personal/1/My%20plan.xlsx?redeem=a/b',
    });
    answer(response);

    await expect(open()).resolves.toMatchObject({ name: 'My plan.xlsx' });
  });

  it.each([
    '',
    'file:///etc/passwd',
    'http://1drv.ms/x/c/1/abc',
    'https://localhost/x',
    'https://127.0.0.1/x',
    'https://1drv.ms.example.com/x',
    'https://1drv.ms@example.com/x',
    'https://user@1drv.ms/x',
    'https://1drv.ms:8443/x',
    'https://1drv.ms./x',
    'https://sharepoint.com/x',
    'https://a.b.sharepoint.com/x',
    'https://a.sharepoint.com.example.com/x',
    'https://asharepoint.com/x',
    'https://example.com/?a=.sharepoint.com',
  ])('refuses %j without asking it', async (link) => {
    await expect(open(link)).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    'http://onedrive.live.com/a',
    'https://169.254.169.254/latest/meta-data',
    'https://onedrive.live.com.example.com/a',
    '//localhost:3000/api',
  ])('does not follow a redirection to %s', async (location) => {
    answer(createRedirect(location));

    await expect(open()).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('gives up after too many redirections', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(createRedirect('/a')));

    await expect(open()).rejects.toThrow('too many redirections');
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it.each([
    'https://login.live.com/login.srf',
    'https://login.microsoftonline.com/common',
    'https://a.sharepoint.com/_layouts/15/Authenticate.aspx?Source=b',
  ])('tells that the file is private when sent to %s', async (location) => {
    answer(createRedirect(location));

    await expect(open()).rejects.toThrow(PRIVATE);
  });

  it.each([
    [401, 403, PRIVATE],
    [403, 403, 'it may be private'],
    [404, 404, 'This file does not exist'],
    [503, 500, 'Microsoft does not answer'],
  ])('explains an answer %i', async (status, newStatus, message) => {
    answer(new Response('', { status }));

    await expect(open()).rejects.toMatchObject({
      message: expect.stringContaining(message) as string,
      status: newStatus,
    });
  });

  it('refuses a web page', async () => {
    answer(new Response('<!DOCTYPE html>'));

    await expect(open()).rejects.toThrow('does not lead to an Excel file');
  });

  it('refuses a file announced as too large', async () => {
    answer(new Response(ZIP, { headers: { 'content-length': '30000000' } }));

    await expect(open()).rejects.toMatchObject({ status: 413 });
  });

  it('stops reading a file that is too large', async () => {
    const cancel = vi.fn<() => void>();
    let chunkCount = 0;

    answer(
      new Response(
        new ReadableStream({
          cancel,
          pull(controller) {
            chunkCount++;
            controller.enqueue(new Uint8Array(1024 * 1024));
          },
        }),
      ),
    );

    await expect(open()).rejects.toMatchObject({ status: 413 });
    expect(cancel).toHaveBeenCalledOnce();
    expect(chunkCount).toBeLessThan(30);
  });

  it('gives up when it is too slow, without telling the link', async () => {
    fetchMock.mockImplementation(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () =>
            reject(new Error(`${LINK} timed out`)),
          );
        }),
    );

    await expect(open(LINK, AbortSignal.timeout(10))).rejects.toMatchObject({
      message: expect.not.stringContaining('1drv.ms') as string,
      status: 500,
    });
  });
});
