import express from 'express';
import { type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpError } from '@/platform/api/HttpError';
import { Logger } from '@/platform/api/Logger';

import { type Download } from '../utils/readDownload';
import registerApi from './SheetEditor.api';

const fetchLinkedFile = vi.hoisted(() =>
  vi.fn<(link: string, signal: AbortSignal) => Promise<Download>>(),
);

vi.mock('./helpers/fetchLinkedFile', () => ({ fetchLinkedFile }));

describe('sendLinkedFile', () => {
  const FILE = { data: new Uint8Array([1, 2, 3]), name: 'été.xlsx' };
  const LINK = 'https://1drv.ms/x/c/1/secret';

  let server: Server;
  let log: string[];

  beforeEach(async () => {
    log = [];
    fetchLinkedFile.mockReset();
    vi.spyOn(Logger, 'info').mockImplementation((text) => log.push(text));
    vi.spyOn(Logger, 'error').mockImplementation((text) => log.push(text));

    const router = express.Router();

    registerApi(router);
    server = express().use('/api/SheetEditor', router).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
  });

  afterEach(() => {
    server.close();
  });

  async function request(visitor: string) {
    const { port } = server.address() as AddressInfo;

    return fetch(`http://localhost:${port}/api/SheetEditor/file`, {
      body: LINK,
      headers: { 'cf-connecting-ip': visitor },
      method: 'POST',
    });
  }

  it('sends the file', async () => {
    fetchLinkedFile.mockResolvedValue(FILE);

    const response = await request('192.0.2.1');

    expect(fetchLinkedFile.mock.calls[0][0]).toBe(LINK);
    expect(response.headers.get('content-type')).toBe(
      'application/octet-stream',
    );
    expect(response.headers.get('content-disposition')).toContain(
      "filename*=UTF-8''%C3%A9t%C3%A9.xlsx",
    );
    await expect(response.bytes()).resolves.toEqual(FILE.data);
  });

  it('explains the errors without logging the link', async () => {
    fetchLinkedFile.mockRejectedValue(new HttpError(403, 'Private'));

    const response = await request('192.0.2.2');

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Private' });
    expect(log.join()).not.toContain('secret');
  });

  it('limits the requests of a visitor', async () => {
    fetchLinkedFile.mockResolvedValue(FILE);

    for (let count = 0; count < 10; count++) {
      await (await request('192.0.2.3')).bytes();
    }
    await expect(request('192.0.2.3')).resolves.toMatchObject({ status: 429 });
    await expect(request('192.0.2.9')).resolves.toMatchObject({ status: 200 });
  });

  it('limits the simultaneous requests', async () => {
    const { promise, resolve } = Promise.withResolvers<Download>();

    fetchLinkedFile.mockReturnValue(promise);

    const requests = Array.from({ length: 3 }, async () =>
      request('192.0.2.4'),
    );

    await vi.waitFor(() => expect(fetchLinkedFile).toHaveBeenCalledTimes(3));
    await expect(request('192.0.2.4')).resolves.toMatchObject({ status: 429 });

    resolve(FILE);
    await Promise.all(
      requests.map(async (response) => (await response).bytes()),
    );
    await vi.waitFor(async () =>
      expect((await request('192.0.2.4')).status).toBe(200),
    );
  });
});
