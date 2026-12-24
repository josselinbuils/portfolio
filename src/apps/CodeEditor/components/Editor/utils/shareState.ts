import { type Action } from '@/platform/state/interfaces/Action';

const REOPEN_DELAY_MS = 1000;
const WS_API_PATHNAME = '/api/CodeEditor/ws';

const clients: {
  dispatch: (action: Action<any>) => void;
  id: number;
  onOpen: () => void;
}[] = [];
let clientId = -1;
let reopenTimeoutID: number | undefined;
let ws: undefined | WebSocket;

/** Ignores the action when disconnected. */
export function dispatchToServer(action: Action<any>): void {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(action));
  }
}

/**
 * `onOpen` is called at each connection, as the server knows nothing about the
 * client then.
 */
export function registerClient(
  dispatch: (action: Action<any>) => void,
  onOpen: () => void,
): () => void {
  const id = ++clientId;

  clients.push({ dispatch, id, onOpen });
  openSocket();

  return () => unregisterClient(id);
}

function openSocket(): void {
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
    if (clients.length > 0) {
      reopenTimeoutID = window.setTimeout(openSocket, REOPEN_DELAY_MS);
    }
  };
  ws.onopen = () => {
    clients.forEach(({ onOpen }) => onOpen());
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
