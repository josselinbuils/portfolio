import WebSocket from 'ws';

import { type Action } from '@/platform/state/interfaces/Action';

export class WSClient {
  private static clientID = -1;
  id: number;
  ws: WebSocket;
  private isAlive = true;
  private readonly state: Record<string, unknown> = {};

  constructor(ws: WebSocket) {
    this.id = ++WSClient.clientID;
    this.ws = ws;
    this.ws.on('pong', () => {
      this.isAlive = true;
    });
  }

  /** Closes the connection if the client has not answered the last time. */
  checkConnection(): void {
    if (!this.isAlive) {
      this.ws.terminate();
      return;
    }
    this.isAlive = false;
    this.ws.ping();
    // The scripts of the client cannot see the pings
    this.dispatch(['HEARTBEAT']);
  }

  dispatch(action: Action<any>): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(action));
    }
  }

  getState(pluginName: string): unknown {
    return this.state[pluginName];
  }

  setState(pluginName: string, state: unknown): void {
    this.state[pluginName] = state;
  }
}
