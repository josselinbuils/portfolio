import express from 'express';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { Logger } from './Logger';

const session = vi.hoisted(() => ({ isValid: true }));

vi.mock('./auth/sessions', () => ({
  isSessionValid: () => Promise.resolve(session.isValid),
}));

describe('Storage.api', () => {
  let origin: string;
  let root: string;
  let server: Server;

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'storage-'));
    vi.spyOn(process, 'cwd').mockReturnValue(root);

    const { default: registerAPI } = await import('./Storage.api');
    const router = express.Router();

    registerAPI(router);
    server = express().use('/api/Storage', router).listen(0);
    await once(server, 'listening');
    origin = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  beforeEach(async () => {
    session.isValid = true;
    vi.spyOn(Logger, 'info').mockImplementation(() => {});
    await fs.rm(path.join(root, 'data'), { force: true, recursive: true });
  });

  afterAll(async () => {
    server.closeAllConnections();
    server.close();
    await fs.rm(root, { recursive: true });
  });

  const request = (
    body?: unknown,
    { from = origin, key = 'sheet-links' } = {},
  ) =>
    fetch(`${origin}/api/Storage/${key}`, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        'content-type': 'application/json',
        cookie: '__Host-session=token',
        origin: from,
      },
      method: body === undefined ? 'GET' : 'PUT',
    });

  it('only answers to the owner', async () => {
    await request({ value: ['a'], version: 0 });
    session.isValid = false;

    for (const response of [
      await request(),
      await request({ value: [], version: 1 }),
    ]) {
      expect(response.status).toBe(401);
      expect(await response.json()).not.toHaveProperty('value');
    }
  });

  it('refuses the changes asked by another site', async () => {
    const body = { value: ['a'], version: 0 };
    const response = await request(body, { from: 'https://example.com' });

    expect(response.status).toBe(403);
  });

  it('gives back the last value', async () => {
    expect(await (await request()).json()).toEqual({ version: 0 });

    await request({ value: ['a'], version: 0 });
    await request({ value: ['a', 'b'], version: 1 });

    expect(await (await request()).json()).toEqual({
      value: ['a', 'b'],
      version: 2,
    });
  });

  it('refuses a change made from an old value, even at the same time', async () => {
    const responses = await Promise.all([
      request({ value: ['a'], version: 0 }),
      request({ value: ['b'], version: 0 }),
    ]);

    expect(responses.map(({ status }) => status)).toEqual(
      expect.arrayContaining([200, 409]),
    );
  });

  it.each([
    ['an unknown key', { value: 1, version: 0 }, { key: 'other' }, 404],
    ['a path', { value: 1, version: 0 }, { key: '..%2Fsheet-links' }, 404],
    ['no value', { version: 0 }, {}, 400],
    ['no version', { value: 1 }, {}, 409],
    ['too much', { value: 'a'.repeat(2 ** 21), version: 0 }, {}, 413],
  ])('refuses %s', async (_, body, options, status) => {
    expect((await request(body, options)).status).toBe(status);
    expect(await (await request()).json()).toEqual({ version: 0 });
  });
});
