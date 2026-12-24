import { Router } from 'express';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';
import WebSocket from 'ws';

import { Logger } from '@/platform/api/Logger';

const WS_PATHNAME = '/api/CodeEditor/ws';

describe('CodeEditor.api', () => {
  let logError: MockInstance<typeof Logger.error>;
  let port: number;
  let root: string;
  let server: http.Server;

  beforeAll(async () => {
    // An empty working directory, so without plugin nor persistent state
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'code-editor-'));
    vi.spyOn(process, 'cwd').mockReturnValue(root);

    const { default: registerAPI } = await import('./CodeEditor.api');

    server = http.createServer();
    await registerAPI(Router(), server);
    server.listen(0);
    await once(server, 'listening');
    ({ port } = server.address() as AddressInfo);
  });

  beforeEach(() => {
    logError = vi.spyOn(Logger, 'error').mockImplementation(() => {});
  });

  afterAll(async () => {
    server.closeAllConnections();
    server.close();
    await fs.rm(root, { recursive: true });
  });

  async function connect(): Promise<WebSocket> {
    const client = new WebSocket(`ws://localhost:${port}${WS_PATHNAME}`);
    await once(client, 'open');
    return client;
  }

  async function expectServerAlive() {
    const client = await connect();
    expect(client.readyState).toBe(WebSocket.OPEN);
    client.terminate();
  }

  it('closes the upgrade requests to another path', async () => {
    const socket = net.connect(port, 'localhost');

    socket.write(
      'GET /other HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n',
    );
    await once(socket.resume(), 'close');

    expect(socket.bytesRead).toBe(0);
    await expectServerAlive();
  });

  it('survives an invalid frame', async () => {
    const client = await connect();
    const { _socket: socket } = client as unknown as { _socket: net.Socket };

    socket.write(Buffer.from([0xff, 0xff, 0xff, 0xff]));
    await once(client, 'close');

    expect(logError).toHaveBeenCalled();
    await expectServerAlive();
  });

  it('closes the connection of a client sending a too large message', async () => {
    const client = await connect();

    client.send('a'.repeat(1024 * 1024 + 1));
    const [code] = (await once(client, 'close')) as [number];

    expect(code).toBe(1009);
    await expectServerAlive();
  });

  it('survives a message which is not JSON', async () => {
    const client = await connect();

    client.send('{');
    await vi.waitFor(() => expect(logError).toHaveBeenCalled());

    expect(client.readyState).toBe(WebSocket.OPEN);
    client.terminate();
  });
});
