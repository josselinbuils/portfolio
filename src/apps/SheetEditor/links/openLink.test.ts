import { beforeEach, describe, expect, it, vi } from 'vitest';

import { openLink } from './openLink';

describe('openLink', () => {
  const ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
  const GOOGLE_LINK = `https://docs.google.com/spreadsheets/d/${ID}/edit?gid=0#gid=0`;
  const MICROSOFT_LINK = 'https://1drv.ms/x/c/1/abc?e=1';
  const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]);

  const fetchMock =
    vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { location: { host: 'localhost:3000' } });
  });

  function createFile() {
    return new Response(ZIP, {
      headers: { 'content-disposition': 'attachment; filename="a.xlsx"' },
    });
  }

  it.each([
    [GOOGLE_LINK, `d/${ID}/export?format=xlsx`],
    [
      `https://docs.google.com/spreadsheets/u/1/d/${ID}/htmlview`,
      `d/${ID}/export?format=xlsx`,
    ],
    [
      `https://docs.google.com/a/example.com/spreadsheets/d/${ID}`,
      `d/${ID}/export?format=xlsx`,
    ],
    [
      `https://drive.google.com/file/d/${ID}/view?resourcekey=0-abc`,
      `d/${ID}/export?format=xlsx&resourcekey=0-abc`,
    ],
    [
      `https://drive.google.com/open?id=${ID}&resourcekey=`,
      `d/${ID}/export?format=xlsx`,
    ],
    [
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ_a/pubhtml?gid=0',
      'd/e/2PACX-1vQ_a/pub?output=xlsx',
    ],
  ])('gets the file of %s', async (link, exportPath) => {
    fetchMock.mockResolvedValue(createFile());

    await expect(openLink(` ${link}\n`)).resolves.toEqual({
      data: ZIP,
      name: 'a.xlsx',
    });
    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://docs.google.com/spreadsheets/${exportPath}`,
    );
  });

  it('asks the server for a Microsoft link, which stays out of the address', async () => {
    fetchMock.mockResolvedValue(createFile());

    await expect(openLink(MICROSOFT_LINK)).resolves.toMatchObject({
      name: 'a.xlsx',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/SheetEditor/file',
      { body: MICROSOFT_LINK, method: 'POST' },
    );
  });

  it.each([
    [401, 'This spreadsheet is private.'],
    [404, 'does not lead to an existing spreadsheet'],
    [410, 'This spreadsheet was deleted.'],
    [500, 'does not lead to a spreadsheet'],
    [200, 'does not lead to a spreadsheet'],
  ])('explains an answer %i of Google', async (status, message) => {
    fetchMock.mockResolvedValue(new Response('<html>', { status }));

    await expect(openLink(GOOGLE_LINK)).rejects.toThrow(message);
  });

  it('refuses a file that is too large', async () => {
    fetchMock.mockResolvedValue(
      new Response(ZIP, { headers: { 'content-length': '60000000' } }),
    );

    await expect(openLink(GOOGLE_LINK)).rejects.toThrow('larger than 50 MB');
  });

  it('explains that there is no answer', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(openLink(GOOGLE_LINK)).rejects.toThrow(
      'Google Sheets does not answer.',
    );
    await expect(openLink(MICROSOFT_LINK)).rejects.toThrow(
      'The server does not answer.',
    );
  });

  it('tells that a spreadsheet is private when only its sign-in page is refused', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetchMock.mockResolvedValueOnce(Response.error());

    await expect(openLink(GOOGLE_LINK)).rejects.toThrow(
      'This spreadsheet is private.',
    );
  });

  it('gives the explanation of the server', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: 'This file is private.' }, { status: 403 }),
    );
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }));

    await expect(openLink(MICROSOFT_LINK)).rejects.toThrow(
      'This file is private.',
    );
    await expect(openLink(MICROSOFT_LINK)).rejects.toThrow(
      'The server does not answer.',
    );
  });

  it.each([
    [`https://docs.google.com/document/d/${ID}/edit`, 'to a spreadsheet'],
    ['https://drive.google.com/drive/folders/abc', 'to a spreadsheet'],
    ['https://example.com/a.xlsx', 'not a link of Google Sheets'],
    [`http://docs.google.com/spreadsheets/d/${ID}`, 'not a link of'],
    ['hello', 'not a link of'],
  ])('refuses %s without asking it', async (link, message) => {
    await expect(openLink(link)).rejects.toThrow(message);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses the Microsoft files of another kind', async () => {
    await expect(openLink('https://1drv.ms/w/s!abc')).rejects.toThrow(
      'does not lead to a spreadsheet',
    );
    await expect(
      openLink('https://a.sharepoint.com/:p:/s/b/c'),
    ).rejects.toThrow('does not lead to a spreadsheet');
  });
});
