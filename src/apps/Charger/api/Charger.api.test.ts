import express from 'express';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { Logger } from '@/platform/api/Logger';

import { type LogAnswer } from '../interfaces';

const NOW = Date.parse('2027-01-02T12:00:00+01:00');
const session = vi.hoisted(() => ({ isValid: true }));

vi.mock('@/platform/api/auth/sessions', () => ({
  isSessionValid: () => Promise.resolve(session.isValid),
}));

describe('Charger.api', () => {
  let directory: string;
  let root: string;
  let server: Server;

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'charger-'));
    directory = path.join(root, 'data', 'Charger');
  });

  beforeEach(async () => {
    session.isValid = true;
    vi.spyOn(process, 'cwd').mockReturnValue(root);
    vi.useFakeTimers({ now: NOW, toFake: ['Date', 'Temporal'] });
    vi.spyOn(Logger, 'info').mockImplementation(() => {});
    await fs.mkdir(directory, { recursive: true });

    const { default: registerAPI } = await import('./Charger.api');
    const router = express.Router();

    registerAPI(router);
    server = express().use('/api/Charger', router).listen(0);
    await once(server, 'listening');
  });

  afterEach(async () => {
    vi.useRealTimers();
    server.closeAllConnections();
    server.close();
    await fs.rm(directory, { force: true, recursive: true });
  });

  afterAll(() => fs.rm(root, { recursive: true }));

  const request = (params = '') =>
    fetch(
      `http://localhost:${(server.address() as AddressInfo).port}/api/Charger/log?${params}`,
      { headers: { cookie: '__Host-session=token' } },
    );
  const read = async (params?: string) =>
    (await (await request(params)).json()) as LogAnswer;
  const write = (file: string, ...lines: string[]) =>
    fs.appendFile(
      path.join(directory, file),
      lines.map((line) => `${line}\n`).join(''),
    );
  const createLine = (time: string, from: string, ...msg: unknown[]) =>
    JSON.stringify({ from, msg, time: `2027-01-02T${time}+01:00` });

  it('only answers to the owner', async () => {
    await write(
      'messages-2027-01-02.jsonl',
      createLine('10:00:00.000', 'charger', 2, '1', 'BootNotification', {}),
    );
    session.isValid = false;
    const response = await request();

    expect(response.status).toBe(401);
    expect(await response.json()).not.toHaveProperty('records');
  });

  it('tells when the logs are missing', async () => {
    await fs.rm(directory, { recursive: true });
    const response = await request();

    expect(response.status).toBe(503);
  });

  it('gives the messages without the heartbeats, but with the silences', async () => {
    await write(
      'messages-2027-01-02.jsonl',
      createLine('10:00:00.000', 'charger', 2, '1', 'BootNotification', {}),
      createLine('10:00:00.010', 'server', 3, '1', { status: 'Accepted' }),
      createLine('10:01:00.000', 'charger', 2, '2', 'Heartbeat', {}),
      createLine('10:01:00.010', 'server', 3, '2', {}),
      '{"cut by a crash',
      createLine('10:11:00.000', 'charger', 2, '3', 'Heartbeat', {}),
      createLine('10:11:00.010', 'server', 3, '3', {}),
    );
    const { lastMessageTime, now, records } = await read();

    expect(now).toBe(NOW);
    expect(lastMessageTime).toBe(Date.parse('2027-01-02T10:11:00+01:00'));
    expect(records).toEqual([
      expect.objectContaining({ from: 'charger' }),
      expect.objectContaining({ from: 'server' }),
      { from: 'relay', silenceMs: 600_000, time: lastMessageTime },
    ]);
  });

  it('only gives what is new, once the line is complete', async () => {
    const file = 'messages-2027-01-02.jsonl';
    await write(
      file,
      createLine('10:00:00.000', 'charger', 2, '1', 'BootNotification', {}),
    );
    const { id, records } = await read();
    const line = createLine('10:00:01.000', 'server', 3, '1', { é: 1 });

    expect(records).toHaveLength(1);
    await fs.appendFile(path.join(directory, file), line.slice(0, 20));
    expect((await read(`id=${id}&after=1`)).records).toEqual([]);
    await fs.appendFile(path.join(directory, file), `${line.slice(20)}\n`);
    expect((await read(`id=${id}&after=1`)).records).toEqual([
      expect.objectContaining({ message: [3, '1', { é: 1 }] }),
    ]);
    // From before a restart of the server
    expect((await read('id=other&after=1')).records).toHaveLength(2);
  });

  it('gives what the relay says, on its clock', async () => {
    await write(
      'events.log',
      '2026-11-01 08:00:00,000 === Charger connected',
      '2027-01-02 09:59:59,500 === Charger connected',
      '2027-01-02 10:00:00,000 [charger] BootNotification {}',
    );

    expect((await read()).records).toEqual([
      {
        from: 'relay',
        text: 'Charger connected',
        time: Date.parse('2027-01-02T09:59:59.500+01:00'),
      },
    ]);
  });

  it('forgets the oldest day when a new one starts', async () => {
    await write(
      'messages-2026-12-03.jsonl',
      createLine('10:00:00.000', 'charger', 2, '1', 'BootNotification', {}),
    );
    const { id, records } = await read();

    expect(records).toHaveLength(1);
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
    const next = await read(`id=${id}&after=1`);

    expect(next.id).not.toBe(id);
    expect(next.records).toEqual([]);
  });
});
