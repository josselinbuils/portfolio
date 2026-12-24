import { describe, expect, it, vi } from 'vitest';

import { commitText, useTextStore } from './text';

describe('commitText', () => {
  it('commits once when removing the input fires its blur event', () => {
    const snapshot = vi.fn<() => void>();
    const fillText = vi.fn<CanvasRenderingContext2D['fillText']>();
    const canvas = {
      getContext: () => ({ fillText }),
    } as unknown as HTMLCanvasElement;
    const remove = vi.fn<() => void>(() => commitText(canvas, snapshot));

    useTextStore.setState({
      input: {
        dataset: { size: '10', x: '1', y: '2' },
        remove,
        value: 'text',
      } as unknown as HTMLTextAreaElement,
    });
    commitText(canvas, snapshot);

    expect(remove).toHaveBeenCalledOnce();
    expect(snapshot).toHaveBeenCalledOnce();
    expect(fillText).toHaveBeenCalledExactlyOnceWith('text', 1, 2);
    expect(useTextStore.getState().input).toBeNull();
  });
});
