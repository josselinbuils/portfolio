import { describe, expect, it } from 'vitest';

import { type TextStyle } from '../../types/Text';
import { TypingHistory } from './TypingHistory';

describe('TypingHistory', () => {
  const style: TextStyle = {
    color: '#000000',
    font: 'sans',
    isBold: false,
    isItalic: false,
    size: 12,
  };
  const createState = (text: string, changes: Partial<TextStyle> = {}) => ({
    end: text.length,
    start: text.length,
    style: { ...style, ...changes },
    text,
  });
  const type = (history: TypingHistory, from: string, letters: string) =>
    Array.from(letters, (_, index) =>
      history.add(createState(from + letters.slice(0, index + 1)), index),
    );

  it('goes back one word at a time, then again', () => {
    const history = new TypingHistory(createState(''));
    type(history, '', 'two words');

    expect(history.move('undo')?.text).toBe('two ');
    expect(history.move('undo')?.text).toBe('');
    expect(history.move('undo')).toBeUndefined();
    expect(history.move('redo')?.text).toBe('two ');
    expect(history.move('redo')?.text).toBe('two words');
  });

  it('goes back over a style, and forgets what comes after a change', () => {
    const history = new TypingHistory(createState('a'));
    history.add(createState('a', { isBold: true }), 0);
    history.add(createState('ab', { isBold: true }), 5000);

    expect(history.move('undo')).toEqual(createState('a', { isBold: true }));
    expect(history.move('undo')).toEqual(createState('a'));
    history.add(createState('ac'), 6000);
    expect(history.move('redo')).toBeUndefined();
  });
});
