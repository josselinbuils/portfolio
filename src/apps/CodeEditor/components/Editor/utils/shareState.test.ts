import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('shareState', () => {
  class FakeWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    onclose?: () => void;
    onopen?: () => void;
    readyState = FakeWebSocket.CONNECTING;
    readonly send = vi.fn<(data: string) => void>();

    constructor() {
      sockets.push(this);
    }

    close() {
      this.readyState = 3;
      this.onclose?.();
    }

    open() {
      this.readyState = FakeWebSocket.OPEN;
      this.onopen?.();
    }
  }

  let sockets: FakeWebSocket[];

  beforeEach(() => {
    // The socket and its clients are kept at module level
    vi.resetModules();
    vi.useFakeTimers();
    sockets = [];
    vi.stubGlobal('WebSocket', FakeWebSocket);
    vi.stubGlobal('window', {
      location: { host: 'localhost', protocol: 'http:' },
      setTimeout,
    });

    return () => vi.useRealTimers();
  });

  it('calls onOpen at each connection', async () => {
    const { dispatchToServer, registerClient } = await import('./shareState');

    registerClient(vi.fn<() => void>(), () =>
      dispatchToServer(['subscribe', {}]),
    );
    sockets[0].open();
    sockets[0].close();
    vi.runAllTimers();
    sockets[1].open();

    expect(sockets).toHaveLength(2);
    expect(sockets[0].send).toHaveBeenCalledExactlyOnceWith('["subscribe",{}]');
    expect(sockets[1].send).toHaveBeenCalledExactlyOnceWith('["subscribe",{}]');
  });

  it('tries again until the server answers', async () => {
    const { registerClient } = await import('./shareState');
    const onOpen = vi.fn<() => void>();

    registerClient(vi.fn<() => void>(), onOpen);
    sockets[0].close();
    vi.runAllTimers();
    sockets[1].close();
    vi.runAllTimers();
    expect(onOpen).not.toHaveBeenCalled();

    sockets[2].open();
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('stops once its last client is unregistered', async () => {
    const { registerClient } = await import('./shareState');

    registerClient(vi.fn<() => void>(), vi.fn<() => void>())();
    vi.runAllTimers();

    expect(sockets).toHaveLength(1);
  });

  it('ignores the actions dispatched while disconnected', async () => {
    const { dispatchToServer, registerClient } = await import('./shareState');

    registerClient(vi.fn<() => void>(), vi.fn<() => void>());
    sockets[0].open();
    sockets[0].close();
    dispatchToServer(['update', {}]);
    vi.runAllTimers();
    sockets[1].open();

    expect(sockets[0].send).not.toHaveBeenCalled();
    expect(sockets[1].send).not.toHaveBeenCalled();
  });
});
