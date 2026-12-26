import { describe, expect, it, vi } from 'vitest';

import {
  addShape,
  cancelDraft,
  openDocument,
  startSketch,
  undoLast,
} from './actions';
import { useCADStore } from './useCADStore';

vi.mock('../kernel/kernelClient', () => ({
  kernelClient: { rebuild: () => Promise.resolve({ bodies: [] }) },
}));

describe('actions', () => {
  function drawSketch(): void {
    openDocument([]);
    startSketch('XY');
    addShape({ diameter: 10, type: 'circle', x: 0, y: 0 }, []);
  }

  function getSketches(): unknown[] {
    return useCADStore
      .getState()
      .history.present.map((feature) =>
        feature.type === 'sketch' ? feature.shapes : undefined,
      );
  }

  it('brings a cancelled sketch back when undoing', () => {
    drawSketch();
    cancelDraft();
    expect(getSketches()).toEqual([]);

    undoLast();
    expect(getSketches()).toEqual([
      [{ diameter: 10, type: 'circle', x: 0, y: 0 }],
    ]);

    undoLast();
    expect(getSketches()).toEqual([]);
  });

  it('keeps nothing of a cancelled sketch without shapes', () => {
    openDocument([]);
    const { history } = useCADStore.getState();

    startSketch('XY');
    cancelDraft();
    expect(useCADStore.getState().history).toBe(history);
  });

  it('keeps the sketch in the document that another one replaces', () => {
    drawSketch();
    openDocument([]);
    undoLast();
    expect(getSketches()).toHaveLength(1);
  });
});
