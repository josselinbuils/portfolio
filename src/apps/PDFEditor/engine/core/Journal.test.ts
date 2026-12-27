import { describe, expect, it, vi } from 'vitest';

import { Journal } from './Journal';

describe('Journal', () => {
  const setup = () => {
    const onChange = vi.fn<(pages: number[]) => void>();
    const isMemoryLow = vi.fn<() => boolean>(() => false);
    const journal = new Journal(onChange, isMemoryLow);
    let text = '';
    const add = (letter: string, stepId?: number) => {
      const previousText = text;

      journal.apply(
        {
          pages: [0],
          redo: () => {
            text = previousText + letter;
          },
          undo: () => {
            text = previousText;
          },
        },
        stepId,
      );
    };
    return { add, getText: () => text, isMemoryLow, journal, onChange };
  };

  it('refuses the changes when the memory is low, but not to undo', () => {
    const { add, getText, isMemoryLow, journal } = setup();
    add('a');
    isMemoryLow.mockReturnValue(true);
    expect(() => add('b')).toThrow('Save it');
    expect(getText()).toBe('a');
    journal.undo();
    expect(getText()).toBe('');
  });

  it('undoes and redoes the changes', () => {
    const { add, getText, journal, onChange } = setup();
    add('a');
    add('b');
    expect(getText()).toBe('ab');
    expect(onChange).toHaveBeenLastCalledWith([0]);

    journal.undo();
    expect(getText()).toBe('a');
    journal.undo();
    expect(getText()).toBe('');
    expect(journal.canUndo).toBe(false);

    journal.redo();
    journal.redo();
    expect(getText()).toBe('ab');
    expect(journal.canRedo).toBe(false);
  });

  it('undoes the changes of a step together', () => {
    const { add, getText, journal } = setup();
    add('a');
    add('b', 1);
    add('c', 1);
    add('d', 2);

    journal.undo();
    expect(getText()).toBe('abc');
    journal.undo();
    expect(getText()).toBe('a');
    journal.redo();
    expect(getText()).toBe('abc');
  });

  it('forgets what was undone after a new change', () => {
    const { add, journal } = setup();
    add('a');
    journal.undo();
    add('b');
    expect(journal.canRedo).toBe(false);
  });

  it('records nothing when a change fails', () => {
    const { journal, onChange } = setup();

    expect(() =>
      journal.apply({
        pages: [0],
        redo: () => {
          throw new Error('Refused');
        },
        undo: () => undefined,
      }),
    ).toThrow('Refused');
    expect(journal.canUndo).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('knows whether the document is as it was saved', () => {
    const { add, journal } = setup();
    expect(journal.isChanged).toBe(false);
    add('a', 1);
    expect(journal.isChanged).toBe(true);
    journal.markSaved();
    expect(journal.isChanged).toBe(false);

    // The same step goes on, but a part of it is saved
    add('b', 1);
    expect(journal.isChanged).toBe(true);
    journal.undo();
    expect(journal.isChanged).toBe(false);
    journal.undo();
    expect(journal.isChanged).toBe(true);
  });

  it('keeps the last 100 steps', () => {
    const { add, getText, journal } = setup();

    for (let index = 0; index < 101; index++) {
      add('a');
    }
    while (journal.canUndo) {
      journal.undo();
    }
    expect(getText()).toBe('a');
    expect(journal.isChanged).toBe(true);
  });
});
