import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { type WebSocket } from 'ws';

import { WSClient } from './WSClient';

describe('WSClient', () => {
  it('closes the connection once the client does not answer', () => {
    const ws = Object.assign(new EventEmitter(), {
      ping: vi.fn<() => void>(),
      send: vi.fn<() => void>(),
      terminate: vi.fn<() => void>(),
    });
    const client = new WSClient(ws as unknown as WebSocket);

    client.checkConnection();
    ws.emit('pong');
    client.checkConnection();
    expect(ws.ping).toHaveBeenCalledTimes(2);
    expect(ws.terminate).not.toHaveBeenCalled();

    client.checkConnection();
    expect(ws.terminate).toHaveBeenCalledOnce();
  });
});
