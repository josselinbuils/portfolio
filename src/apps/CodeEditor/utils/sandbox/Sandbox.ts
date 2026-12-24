import { Deferred } from '@josselinbuils/utils/Deferred';
import { Subject } from '@josselinbuils/utils/Subject';

import { describeError, describeValue } from '../describeLog';
import {
  type SandboxApi,
  type SandboxLog,
  type SandboxRequest,
  type SandboxResponse,
} from './interfaces';
import { runUserCode } from './runUserCode';

/** Time left to the code of the user to answer a question. */
export const TURN_TIME_MS = 1000;

const MAX_LOGS_PER_TASK = 1000;

const WORKER_CODE = `(${String(runUserCode)})(${String(describeError)}, ${String(describeValue)}, ${MAX_LOGS_PER_TASK})`;

/**
 * Page without any origin, which gives no access to the storage of the site,
 * whose worker inherits the policy, which refuses any network access.
 */
const ISOLATED_PAGE = `\
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-eval' 'unsafe-inline' blob:">
<script>
onmessage = ({ data, ports }) => {
  const blob = new Blob([data], { type: 'text/javascript' });
  window.worker = new Worker(URL.createObjectURL(blob));
  window.worker.postMessage(undefined, ports);
};
</script>`;

/** Game played by the code of the user. */
export type SandboxGame = {
  api: SandboxApi;
  play: (signal: AbortSignal) => Promise<void>;
};

/** Runs the code of the user away from the page, one run at a time. */
export class Sandbox {
  readonly logs = new Subject<SandboxLog>();
  readonly running = new Subject<boolean>(false);
  private answer?: Deferred<unknown[]>;
  private currentRun?: AbortController;
  private isPlaying = false;
  private port?: MessagePort;

  /** @returns The arguments of the function called by the user to answer. */
  ask = (
    callbackName: string,
    data: unknown,
    context: Record<string, unknown> = {},
  ): Promise<unknown[]> => {
    this.answer = new Deferred();
    this.send({
      question: { callbackName, context, data, timeMs: TURN_TIME_MS },
      type: 'ask',
    });
    return this.answer.promise;
  };

  /** Stops the code and displays the reason. */
  fail(message: string): void {
    this.stop();
    this.logs.next({ message, type: 'error' });
  }

  log(message: string, onClick?: () => void): void {
    this.logs.next({ onClick, type: 'log', values: [message] });
  }

  run(code: string, game?: SandboxGame): void {
    this.stop();

    const { port1, port2 } = new MessageChannel();
    const iframe = document.createElement('iframe');
    const run = new AbortController();

    iframe.hidden = true;
    iframe.onload = () =>
      iframe.contentWindow?.postMessage(WORKER_CODE, '*', [port2]);
    iframe.sandbox.add('allow-scripts');
    iframe.srcdoc = ISOLATED_PAGE;
    document.body.append(iframe);

    port1.onmessage = ({ data }: MessageEvent<SandboxResponse>) =>
      this.handleResponse(data, run.signal, game);
    run.signal.addEventListener('abort', () => {
      port1.close();
      iframe.remove();
    });

    this.currentRun = run;
    this.port = port1;
    this.running.next(true);
    this.send({ api: game?.api, code, type: 'run' });
  }

  stop(): void {
    this.currentRun?.abort();
    this.answer?.reject(this.currentRun?.signal.reason);
    this.answer = undefined;
    this.isPlaying = false;
    this.running.next(false);
  }

  private handleResponse(
    response: SandboxResponse,
    signal: AbortSignal,
    game?: SandboxGame,
  ): void {
    if (signal.aborted) {
      return;
    }

    switch (response.type) {
      case 'answer':
        this.answer?.resolve(response.values);
        this.answer = undefined;
        break;

      case 'evaluated':
        this.running.next(this.isPlaying);
        break;

      case 'failure':
        if (this.answer !== undefined) {
          this.answer.reject(new Error(response.message));
        } else {
          this.fail(response.message);
        }
        break;

      case 'start':
        void this.startGame(signal, game);
        break;

      default:
        this.logs.next(response);
    }
  }

  private send(request: SandboxRequest): void {
    this.port?.postMessage(request);
  }

  private async startGame(
    signal: AbortSignal,
    game?: SandboxGame,
  ): Promise<void> {
    if (this.isPlaying) {
      return;
    }
    this.isPlaying = true;
    this.running.next(true);
    await game?.play(signal);

    if (!signal.aborted) {
      this.isPlaying = false;
      this.running.next(false);
    }
  }
}
