import { Deferred } from '@josselinbuils/utils/Deferred';

import { PROD_HOSTNAME } from '@/platform/constants';
import { noop } from '@/platform/utils/noop';

import { type Log } from './Log';

const RETRY_DELAY_MS = 2000;

export type BMError = {
  code: number;
  message: string;
};

export type BMMessage =
  | { type: 'authToken' | 'success'; value: string }
  | { type: 'error'; value?: BMError }
  | { type: 'logs'; value: Log[] };

export type MessageType =
  'authToken' | 'command' | 'error' | 'logs' | 'success';

export class BuildManagerClient {
  private closeHandler: () => void = noop;
  private errorHandler: (error?: BMError) => void = noop;
  private messageHandler: (message: BMMessage) => Promise<void> | void = noop;
  private readonly readyDeferred = new Deferred<BuildManagerClient>();
  private retryTimeout?: number;
  private readonly ws: WebSocket;

  constructor() {
    const ws = new WebSocket(`wss://${PROD_HOSTNAME}/build-manager`);

    ws.onclose = () => {
      this.clearRetryTimeout();
      this.closeHandler();
    };

    ws.onerror = (event) => {
      console.error(event);
      this.clearRetryTimeout();
      this.readyDeferred.reject();
      this.errorHandler();
    };

    ws.onmessage = (event) => {
      this.clearRetryTimeout();

      try {
        const message = JSON.parse(String(event.data)) as BMMessage;

        if (message.type === 'error') {
          this.errorHandler(message.value);
        } else {
          Promise.resolve(this.messageHandler(message)).catch(
            (error: unknown) => {
              console.error(error);
              this.errorHandler();
            },
          );
        }
      } catch (error) {
        console.error(error);
        this.errorHandler();
      }
    };

    ws.onopen = () => this.readyDeferred.resolve(this);

    this.ws = ws;
  }

  onClose(closeHandler: () => void): this {
    this.closeHandler = closeHandler;
    return this;
  }

  onError(errorHandler: (error?: BMError) => void): this {
    this.errorHandler = errorHandler;
    return this;
  }

  onMessage(
    messageHandler: (message: BMMessage) => Promise<void> | void,
  ): this {
    this.messageHandler = messageHandler;
    return this;
  }

  send(type: MessageType, value: unknown): this {
    if (this.ws.readyState === this.ws.OPEN) {
      const message = JSON.stringify({ type, value });
      this.ws.send(message);
      this.clearRetryTimeout();
      this.retryTimeout = window.setTimeout(
        () => this.ws.send(message),
        RETRY_DELAY_MS,
      );
    }
    return this;
  }

  stop(): void {
    if (this.ws.readyState < this.ws.CLOSING) {
      this.ws.close();
    }
  }

  async waitUntilReady(): Promise<BuildManagerClient> {
    return this.readyDeferred.promise;
  }

  private clearRetryTimeout(): void {
    if (this.retryTimeout !== undefined) {
      window.clearTimeout(this.retryTimeout);
      delete this.retryTimeout;
    }
  }
}
