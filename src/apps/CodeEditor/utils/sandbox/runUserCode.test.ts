import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { noop } from '@/platform/utils/noop';

import { describeError, describeValue } from '../describeLog';
import { type SandboxRequest, type SandboxResponse } from './interfaces';
import { runUserCode } from './runUserCode';

describe('runUserCode', () => {
  const MAX_LOGS = 5;
  const channels: MessageChannel[] = [];

  /** Runs the code from its text, in a context with nothing but its globals. */
  function start(): {
    responses: SandboxResponse[];
    send: (request: SandboxRequest) => void;
  } {
    const channel = new MessageChannel();
    const responses: SandboxResponse[] = [];
    const workerGlobal = {
      console: { error: noop, log: noop },
      onmessage: noop as (event: { ports: MessagePort[] }) => void,
      performance,
      setTimeout,
    };

    vm.createContext(Object.assign(workerGlobal, { self: workerGlobal }));
    vm.runInContext(
      `(${String(runUserCode)})(${String(describeError)}, ${String(describeValue)}, ${MAX_LOGS})`,
      workerGlobal,
      'worker.js',
    );
    workerGlobal.onmessage({ ports: [channel.port2] });
    channel.port1.onmessage = ({ data }: MessageEvent<SandboxResponse>) =>
      responses.push(data);
    channels.push(channel);

    return {
      responses,
      send: (request) => channel.port1.postMessage(request),
    };
  }

  afterEach(() => {
    channels.splice(0).forEach(({ port1 }) => port1.close());
  });

  it('sends the logs, the result and the errors', async () => {
    const { responses, send } = start();
    const object = `{ b: '<i>', toJSON() { return { b: this.b }; } }`;

    send({
      code: `console.log('a', 1, [${object}, null]); console.error('c'); 2`,
      type: 'run',
    });
    send({ code: '\n  missing()', type: 'run' });

    await vi.waitFor(() => expect(responses).toHaveLength(6));
    expect(responses).toEqual([
      {
        type: 'log',
        values: [
          'a',
          { code: '1' },
          [{ text: '{"b":"<i>"}' }, { code: 'null' }],
        ],
      },
      { message: 'c', type: 'error' },
      { type: 'log', values: [{ code: '2' }] },
      { type: 'evaluated' },
      { message: 'missing is not defined\n    at 2:3', type: 'error' },
      { type: 'evaluated' },
    ]);
  });

  it('limits the logs of an endless loop', async () => {
    const { responses, send } = start();

    send({
      code: `for (let i = 0; i < 10; i++) { console.log('a'); }`,
      type: 'run',
    });

    await vi.waitFor(() =>
      expect(responses).toContainEqual({ type: 'evaluated' }),
    );
    expect(responses).toHaveLength(MAX_LOGS + 1);
  });

  it('plays when asked, only once', async () => {
    const { responses, send } = start();

    send({
      api: { answers: { onMyTurn: 'placeMyMark' }, name: 'ticTacToe' },
      code: `
        const { onMyTurn, placeMyMark, start } = window.ticTacToe;
        onMyTurn((grid, { moves: [{ x, y }], timeLeft }) => {
          if (timeLeft() > 0 && timeLeft() <= 1000) {
            placeMyMark(x, y);
            placeMyMark(x, y);
          }
        });
        start();`,
      type: 'run',
    });
    send({
      question: {
        callbackName: 'onMyTurn',
        context: { inARow: 1, moves: [{ x: 0, y: 0 }] },
        data: [['']],
        timeMs: 1000,
      },
      type: 'ask',
    });

    await vi.waitFor(() => expect(responses).toHaveLength(4));
    expect(responses[0]).toEqual({ type: 'start' });
    expect(responses[2]).toEqual({ type: 'answer', values: [0, 0] });
    expect(responses[3]).toEqual({
      message: 'This is not your turn!\n    at 6:13',
      type: 'failure',
    });
  });
});
