import fs from 'node:fs/promises';
import { type IncomingMessage } from 'node:http';
import path from 'node:path';
import { type WebSocket, WebSocketServer } from 'ws';

import { Logger } from '@/platform/api/Logger';
import { type Action } from '@/platform/state/interfaces/Action';

import { ExecQueue } from './ExecQueue';
import { WSClient } from './WSClient';

const PERSISTENT_STATE_FILE_PATH = path.join(
  process.cwd(),
  'persistentState.json',
);
const HEARTBEAT_INTERVAL_MS = 10_000;
const MAX_PAYLOAD_BYTES = 1024 * 1024;

export type WSPlugin = {
  loadPersistentState?: (state: any) => unknown;
  name: string;
  onWSClientClose?: (wsClient: WSClient) => unknown;
  onWSClientOpen?: (wsClient: WSClient) => unknown;
  reduce: (wsClient: WSClient, action: Action<any>) => unknown;
};

export class WSServer {
  readonly clients = [] as WSClient[];
  private readonly fsUpdateQueue = new ExecQueue();
  private plugins: WSPlugin[] = [];
  private readonly requestQueue = new ExecQueue();
  private readonly server: WebSocketServer;
  private state: Record<string, unknown> = {};

  constructor() {
    this.server = new WebSocketServer({
      maxPayload: MAX_PAYLOAD_BYTES,
      noServer: true,
    });
    this.server.on('connection', this.handleConnection.bind(this));

    setInterval(() => {
      this.clients.forEach((client) => client.checkConnection());
    }, HEARTBEAT_INTERVAL_MS).unref();
  }

  getClientFromWS(ws: WebSocket): WSClient {
    const client = this.clients.find((wsClient) => wsClient.ws === ws);

    if (client === undefined) {
      throw new Error('Unable to find client');
    }
    return client;
  }

  handleUpgrade(req: IncomingMessage): void {
    this.server.handleUpgrade(req, req.socket, Buffer.from([]), (ws) =>
      this.server.emit('connection', ws, req),
    );
  }

  async init() {
    const pluginPaths = await Array.fromAsync(
      fs.glob('src/apps/CodeEditor/**/*.wsPlugin.ts'),
      (pluginPath) => path.resolve(pluginPath),
    );
    this.plugins = await Promise.all(
      pluginPaths.map(async (pluginPath) => {
        const { default: Plugin } = (await import(pluginPath)) as {
          default: new (wsServer: WSServer) => WSPlugin;
        };
        return new Plugin(this);
      }),
    );
    await this.loadPersistentState();
  }

  savePersistentState(pluginName: string, state: Record<any, any>): void {
    // Avoids race conditions
    this.fsUpdateQueue.enqueue(async () =>
      fs.writeFile(
        PERSISTENT_STATE_FILE_PATH,
        JSON.stringify({ ...this.state, [pluginName]: state }),
      ),
    );
  }

  private handleConnection(ws: WebSocket): void {
    // Without listener, an invalid frame would crash the process
    ws.on('error', (error) => Logger.error(error.stack as string));

    this.requestQueue.enqueue(() => {
      const wsClient = new WSClient(ws);
      this.clients.push(wsClient);

      for (const plugin of this.plugins) {
        plugin.onWSClientOpen?.(wsClient);
      }

      ws.on('close', () => {
        const clientIndex = this.clients.indexOf(wsClient);

        if (clientIndex !== -1) {
          this.clients.splice(clientIndex, 1);
        }

        for (const plugin of this.plugins) {
          plugin.onWSClientClose?.(wsClient);
        }
      });

      ws.on('message', (data) => {
        this.requestQueue.enqueue(() => {
          try {
            const action = JSON.parse(
              // binaryType is 'nodebuffer' by default
              (data as Buffer).toString(),
            ) as Action;

            for (const plugin of this.plugins) {
              plugin.reduce(wsClient, action);
            }
          } catch (error) {
            Logger.error(String((error as Error).stack));
          }
        });
      });
    });
  }

  private async loadPersistentState(): Promise<void> {
    try {
      const rawState = await fs.readFile(PERSISTENT_STATE_FILE_PATH, 'utf8');

      this.state = JSON.parse(rawState || '{}') as Record<string, unknown>;

      for (const plugin of this.plugins) {
        if (plugin.name in this.state) {
          plugin.loadPersistentState?.(this.state[plugin.name]);
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return; // File does not exist
      }
      throw error;
    }
  }
}
