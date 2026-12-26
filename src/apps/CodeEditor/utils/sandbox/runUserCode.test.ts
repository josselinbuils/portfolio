import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { noop } from '@/platform/utils/noop';

import { createLogDescriber } from '../describeLog';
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
      addEventListener: noop,
      clearInterval,
      clearTimeout,
      console: {
        debug: noop,
        error: noop,
        info: noop,
        log: noop,
        table: noop,
        warn: noop,
      },
      onmessage: noop as (event: { ports: MessagePort[] }) => void,
      performance,
      setInterval,
      setTimeout,
    };

    vm.createContext(Object.assign(workerGlobal, { self: workerGlobal }));
    vm.runInContext(
      `(${String(runUserCode)})((${String(createLogDescriber)})(), ${MAX_LOGS})`,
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

    send({
      code: `console.log('a', 1, [{ b: '<i>' }, null]); console.error('c', 3); 2`,
      type: 'run',
    });
    send({ code: '\n  missing()', type: 'run' });

    await vi.waitFor(() => expect(responses).toHaveLength(5));
    expect(responses.filter(({ type }) => type !== 'activity')).toEqual([
      {
        type: 'log',
        values: [
          'a',
          { code: '1' },
          [{ text: '{"b":"<i>"}' }, { code: 'null' }],
        ],
      },
      { message: 'c 3', type: 'error' },
      { type: 'log', values: [{ code: '2' }] },
      { message: 'missing is not defined\n    at 2:3', type: 'error' },
    ]);
  });

  it('is active until the end of the timers', async () => {
    const { responses, send } = start();

    send({
      code: `
        const id = setInterval(() => console.warn('tick'), 20);
        setTimeout(() => setTimeout(() => clearInterval(id), 20), 10);
        clearTimeout(setTimeout(() => console.log('never'), 5000));`,
      type: 'run',
    });

    await vi.waitFor(() => expect(responses).toHaveLength(2));
    expect(responses).toEqual([
      { type: 'log', values: ['tick'] },
      { isActive: false, type: 'activity' },
    ]);
  });

  it.each([`'use strict'; const a = 1;`, 'Promise.resolve(1)'])(
    'shows no result for %s',
    async (code) => {
      const { responses, send } = start();

      send({ code, type: 'run' });

      await vi.waitFor(() => expect(responses).toHaveLength(1));
      expect(responses).toEqual([{ isActive: false, type: 'activity' }]);
    },
  );

  it('limits the logs of an endless loop', async () => {
    const { responses, send } = start();

    send({
      code: `for (let i = 0; i < 10; i++) { console.log('a'); }`,
      type: 'run',
    });

    await vi.waitFor(() =>
      expect(responses).toContainEqual({ isActive: false, type: 'activity' }),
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
    expect(responses.filter(({ type }) => type !== 'activity')).toEqual([
      { type: 'start' },
      { type: 'answer', values: [0, 0] },
      { message: 'This is not your turn!\n    at 6:13', type: 'failure' },
    ]);
  });
});
