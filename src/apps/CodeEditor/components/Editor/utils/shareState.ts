import { Deferred } from '@josselinbuils/utils/Deferred';

import { type Action } from '@/platform/state/interfaces/Action';

const REOPEN_DELAY_MS = 1000;
const WS_API_PATHNAME = '/api/CodeEditor/ws';

const clients: { dispatch: (action: Action<any>) => void; id: number }[] = [];
let wsConnectedDeferred = new Deferred<void>();
let clientId = -1;
let reopenTimeoutID: number | undefined;
let ws: undefined | WebSocket;
let wsReadyPromise: Promise<unknown> | undefined;

export async function dispatchToServer(action: Action<any>) {
  await wsConnectedDeferred.promise;
  ws?.send(JSON.stringify(action));
}

export function registerClient(
  dispatch: (action: Action<any>) => void,
): () => void {
  const id = ++clientId;

  clients.push({ dispatch, id });
  void openSocket();

  return () => unregisterClient(id);
}

async function openSocket(): Promise<void> {
  // Ensures that the WebSocket server is started
  wsReadyPromise ??= fetch(WS_API_PATHNAME);
  await wsReadyPromise;

  const isAlreadyOpen =
    ws?.readyState === WebSocket.CONNECTING ||
    ws?.readyState === WebSocket.OPEN;

  if (isAlreadyOpen || clients.length === 0) {
    return;
  }

  const { host, protocol } = window.location;
  const wsProtocol = protocol === 'https:' ? `wss:` : `ws:`;

  ws = new WebSocket(`${wsProtocol}//${host}${WS_API_PATHNAME}`);

  ws.onclose = () => {
    wsConnectedDeferred = new Deferred<void>();

    if (clients.length > 0) {
      reopenTimeoutID = window.setTimeout(
        () => void openSocket(),
        REOPEN_DELAY_MS,
      );
    }
  };
  ws.onopen = () => {
    wsConnectedDeferred.resolve();
  };
  ws.onmessage = (event) => {
    try {
      const action = JSON.parse(String(event.data)) as Action;
      clients.forEach(({ dispatch }) => dispatch(action));
    } catch (error) {
      console.error(error);
    }
  };
}

function unregisterClient(id: number): void {
  clients.splice(
    clients.findIndex((client) => client.id === id),
    1,
  );
  if (clients.length === 0) {
    clearTimeout(reopenTimeoutID);
    ws?.close();
    ws = undefined;
  }
}
