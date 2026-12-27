import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { finishFieldTyping, typeInField } from './fieldActions';
import { type PDFApp } from './PDFApp';

describe('fieldActions', () => {
  const setup = () => {
    const setFieldValue = vi.fn<PDFApp['engine']['setFieldValue']>(
      async () => {},
    );
    const app = { engine: { setFieldValue }, fieldTyping: {} };

    return { app: app as unknown as PDFApp, setFieldValue };
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends the first key, then the text at each pause', async () => {
    const { app, setFieldValue } = setup();

    for (const text of ['A', 'Ad', 'Ada']) {
      void typeInField(app, 3, text, 1);
    }
    expect(setFieldValue.mock.calls).toEqual([[3, 'A', 1]]);
    await vi.runAllTimersAsync();
    expect(setFieldValue.mock.calls).toEqual([
      [3, 'A', 1],
      [3, 'Ada', 1],
    ]);
  });

  it('sends the rest once when something else is done', async () => {
    const { app, setFieldValue } = setup();

    void typeInField(app, 3, 'A', 1);
    void typeInField(app, 3, 'Ad', 1);
    await finishFieldTyping(app);
    expect(setFieldValue).toHaveBeenLastCalledWith(3, 'Ad', 1);
    await finishFieldTyping(app);
    await vi.runAllTimersAsync();
    expect(setFieldValue).toHaveBeenCalledTimes(2);
  });
});
