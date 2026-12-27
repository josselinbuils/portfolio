import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EngineResponse } from './engineWorker';

import { type DocumentState } from '../../types/Document';
import { createEngineClient } from './createEngineClient';

describe('createEngineClient', () => {
  class FakeWorker extends EventTarget {
    static last: FakeWorker;
    readonly postMessage = vi.fn<(message: unknown) => void>();
    readonly terminate = vi.fn<() => void>();

    constructor() {
      super();
      FakeWorker.last = this;
    }

    respond(data: EngineResponse): void {
      this.dispatchEvent(new MessageEvent('message', { data }));
    }
  }

  const setup = () => {
    const onBlocked = vi.fn<(giveUp: () => void) => void>();
    const onCrash = vi.fn<(message: string) => void>();
    const onStateChange = vi.fn<(state: DocumentState) => void>();
    const client = createEngineClient({ onBlocked, onCrash, onStateChange });
    return { ...client, onBlocked, onCrash, onStateChange };
  };

  beforeEach(() => {
    vi.stubGlobal('Worker', FakeWorker);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('gives the state before the result', async () => {
    const { engine, onStateChange } = setup();
    const promise = engine.undo().then(() => {
      expect(onStateChange).toHaveBeenCalledWith(state);
    });
    const state = {
      canRedo: true,
      canUndo: false,
      isChanged: false,
      pages: [],
      stepCount: 0,
    };

    expect(FakeWorker.last.postMessage).toHaveBeenCalledWith({
      args: [],
      id: 0,
      method: 'undo',
    });
    FakeWorker.last.respond({ id: 0, result: undefined, state });
    await promise;
    expect.assertions(2);
  });

  it('rejects with the sentence of the worker', async () => {
    const { engine, onCrash } = setup();
    const promise = engine.getTextLines(3);
    FakeWorker.last.respond({
      error: 'No file is open.',
      id: 0,
      isFatal: false,
    });

    await expect(promise).rejects.toThrow('No file is open.');
    expect(onCrash).not.toHaveBeenCalled();
  });

  it('cancels what is no longer needed', async () => {
    const { withSignal } = setup();
    const controller = new AbortController();
    const promise = withSignal(controller.signal).drawPage(0, 1);
    controller.abort();

    await expect(promise).rejects.toBe(controller.signal.reason);
    expect(FakeWorker.last.postMessage).toHaveBeenLastCalledWith({
      canceledId: 0,
    });
  });

  it('starts a new worker after a crash', async () => {
    const { engine, onCrash } = setup();
    const promises = [engine.getTextLines(0), engine.getTextLines(1)];
    const worker = FakeWorker.last;
    worker.respond({ error: 'Crash', id: 0, isFatal: true });

    await expect(promises[0]).rejects.toThrow('Crash');
    await expect(promises[1]).rejects.toThrow('Crash');
    expect(onCrash).toHaveBeenCalledExactlyOnceWith('Crash');
    expect(worker.terminate).toHaveBeenCalledOnce();

    const nextPromise = engine.getTextLines(0);
    expect(FakeWorker.last).not.toBe(worker);
    FakeWorker.last.respond({ id: 2, result: [] });
    await expect(nextPromise).resolves.toEqual([]);
  });

  it('lets an engine that does not answer be stopped', async () => {
    vi.useFakeTimers();
    const { engine, onBlocked, onCrash } = setup();
    const first = engine.getTextLines(0);
    FakeWorker.last.respond({ id: 0, result: [] });
    await first;

    vi.advanceTimersByTime(60_000);
    expect(onBlocked).not.toHaveBeenCalled();

    const promise = engine.getTextLines(1);
    vi.advanceTimersByTime(60_000);
    const giveUp = onBlocked.mock.lastCall![0];
    giveUp();
    giveUp();

    await expect(promise).rejects.toThrow('was stopped');
    expect(FakeWorker.last.terminate).toHaveBeenCalledOnce();
    expect(onCrash).toHaveBeenCalledOnce();
  });

  it('tells once that the engine cannot be loaded', async () => {
    const { engine, onCrash } = setup();
    const promise = engine.getTextLines(0);
    FakeWorker.last.dispatchEvent(new Event('error'));
    FakeWorker.last.dispatchEvent(new Event('error'));

    await expect(promise).rejects.toThrow('could not be loaded');
    expect(onCrash).toHaveBeenCalledOnce();
  });
});
