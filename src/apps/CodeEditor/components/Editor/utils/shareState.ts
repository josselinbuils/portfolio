import { type Action } from '@/platform/state/interfaces/Action';

const REOPEN_DELAY_MS = 1000;
/** Longer than the time between two heartbeats of the server. */
const SILENCE_TIMEOUT_MS = 15_000;
const WS_API_PATHNAME = '/api/CodeEditor/ws';

type SocketClient = {
  dispatch: (action: Action<any>) => void;
  /** Called at each lost connection and failed attempt. */
  onClose: () => void;
  /** Called at each connection, as the server knows nothing about the client then. */
  onOpen: () => void;
};

const clients: SocketClient[] = [];
let reopenTimeoutID: number | undefined;
let ws: undefined | WebSocket;

/** Ignores the action when disconnected. */
export function dispatchToServer(action: Action<any>): void {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(action));
  }
}

export function registerClient(client: SocketClient): () => void {
  clients.push(client);
  openSocket();

  return () => unregisterClient(client);
}

function openSocket(): void {
  if (ws !== undefined) {
    return;
  }

  const { host, protocol } = window.location;
  const wsProtocol = protocol === 'https:' ? `wss:` : `ws:`;

  const socket = new WebSocket(`${wsProtocol}//${host}${WS_API_PATHNAME}`);
  let silenceTimeoutID: number | undefined;

  const handleClose = () => {
    clearTimeout(silenceTimeoutID);

    if (ws === socket) {
      ws = undefined;
      reopenTimeoutID = window.setTimeout(openSocket, REOPEN_DELAY_MS);
      clients.forEach(({ onClose }) => onClose());
    }
  };
  // A connection can be lost without any event
  const waitForMessage = () => {
    clearTimeout(silenceTimeoutID);
    silenceTimeoutID = window.setTimeout(() => {
      handleClose();
      socket.close();
    }, SILENCE_TIMEOUT_MS);
  };

  ws = socket;
  waitForMessage();

  socket.onclose = handleClose;
  socket.onopen = () => {
    clients.forEach(({ onOpen }) => onOpen());
  };
  socket.onmessage = (event) => {
    waitForMessage();

    try {
      const action = JSON.parse(String(event.data)) as Action;
      clients.forEach(({ dispatch }) => dispatch(action));
    } catch (error) {
      console.error(error);
    }
  };
}

function unregisterClient(client: SocketClient): void {
  clients.splice(clients.indexOf(client), 1);

  if (clients.length === 0) {
    const socket = ws;

    clearTimeout(reopenTimeoutID);
    ws = undefined;
    socket?.close();
  }
}
