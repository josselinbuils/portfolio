import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('shareState', () => {
  class FakeWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    onclose?: () => void;
    onmessage?: (event: { data: string }) => void;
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

  const client = {
    dispatch: vi.fn<() => void>(),
    onClose: vi.fn<() => void>(),
    onOpen: vi.fn<() => void>(),
  };
  let sockets: FakeWebSocket[];

  beforeEach(() => {
    // The socket and its clients are kept at module level
    vi.resetModules();
    vi.clearAllMocks();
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

    registerClient({
      ...client,
      onOpen: () => dispatchToServer(['subscribe', {}]),
    });
    sockets[0].open();
    sockets[0].close();
    vi.advanceTimersByTime(1000);
    sockets[1].open();

    expect(sockets).toHaveLength(2);
    expect(sockets[0].send).toHaveBeenCalledExactlyOnceWith('["subscribe",{}]');
    expect(sockets[1].send).toHaveBeenCalledExactlyOnceWith('["subscribe",{}]');
  });

  it('tries again until the server answers', async () => {
    const { registerClient } = await import('./shareState');

    registerClient(client);
    sockets[0].close();
    vi.advanceTimersByTime(1000);
    sockets[1].close();
    vi.advanceTimersByTime(1000);
    expect(client.onOpen).not.toHaveBeenCalled();
    expect(client.onClose).toHaveBeenCalledTimes(2);

    sockets[2].open();
    expect(client.onOpen).toHaveBeenCalledOnce();
  });

  it('opens another socket when the server is silent', async () => {
    const { registerClient } = await import('./shareState');

    registerClient(client);
    sockets[0].open();
    vi.advanceTimersByTime(10_000);
    sockets[0].onmessage?.({ data: '["HEARTBEAT"]' });
    vi.advanceTimersByTime(10_000);
    expect(client.onClose).not.toHaveBeenCalled();

    vi.advanceTimersByTime(6_000);
    expect(client.onClose).toHaveBeenCalledOnce();
    expect(sockets).toHaveLength(2);
  });

  it('stops once its last client is unregistered', async () => {
    const { registerClient } = await import('./shareState');

    registerClient(client)();
    vi.runAllTimers();

    expect(sockets).toHaveLength(1);
  });

  it('ignores the actions dispatched while disconnected', async () => {
    const { dispatchToServer, registerClient } = await import('./shareState');

    registerClient(client);
    sockets[0].open();
    sockets[0].close();
    dispatchToServer(['update', {}]);
    vi.advanceTimersByTime(1000);
    sockets[1].open();

    expect(sockets[0].send).not.toHaveBeenCalled();
    expect(sockets[1].send).not.toHaveBeenCalled();
  });
});
