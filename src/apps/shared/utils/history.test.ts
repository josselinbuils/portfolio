import { describe, expect, it } from 'vitest';

import { commit, createHistory, redo, undo } from './history';

describe('history', () => {
  it('goes back and forth between the committed values', () => {
    const history = commit(commit(createHistory('a'), 'b'), 'c');

    expect(undo(history).present).toBe('b');
    expect(undo(undo(history)).present).toBe('a');
    expect(redo(undo(history))).toEqual(history);
  });

  it('does nothing when there is nothing to undo or redo', () => {
    const history = createHistory('a');

    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  it('forgets what was undone once something else is committed', () => {
    const history = commit(undo(commit(createHistory('a'), 'b')), 'c');

    expect(history).toEqual({ future: [], past: ['a'], present: 'c' });
  });

  it('keeps the last 100 changes', () => {
    let history = createHistory(0);

    for (let value = 1; value <= 150; value++) {
      history = commit(history, value);
    }
    expect(history.past).toHaveLength(100);
    expect(history.past[0]).toBe(50);
  });
});
