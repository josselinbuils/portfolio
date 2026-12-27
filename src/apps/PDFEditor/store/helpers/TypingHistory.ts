import { type TextStyle } from '../../types/Text';

export type TypingState = {
  /** The caret, and the other end of what is selected. */
  end: number;
  start: number;
  style: TextStyle;
  text: string;
};

const PAUSE_MS = 1000;

/** What was typed since the text is being edited, one word or one style at a time. */
export class TypingHistory {
  private readonly future: TypingState[] = [];

  /** Of the last change that the next one can join. */
  private lastTime = -Infinity;

  private readonly past: TypingState[] = [];

  constructor(private present: TypingState) {}

  add(state: TypingState, time = performance.now()): void {
    if (!this.isSameWord(state) || time - this.lastTime > PAUSE_MS) {
      this.past.push(this.present);
    }
    this.future.length = 0;
    this.lastTime = time;
    this.present = state;
  }

  /** The state to go to, if there is one. */
  move(direction: 'redo' | 'undo'): TypingState | undefined {
    const [from, to] =
      direction === 'undo'
        ? [this.past, this.future]
        : [this.future, this.past];
    const state = from.pop();

    if (state) {
      to.push(this.present);
      this.lastTime = -Infinity;
      this.present = state;
    }
    return state;
  }

  private isSameWord({ end, style, text }: TypingState): boolean {
    const { end: caret, style: oldStyle, text: oldText } = this.present;
    const typed = text.slice(caret, end);

    return (
      JSON.stringify(style) === JSON.stringify(oldStyle) &&
      // Letters added or removed one by one, up to the start of the next word
      Math.abs(text.length - oldText.length) === 1 &&
      !(/\S/.test(typed) && /\s$/.test(oldText.slice(0, caret)))
    );
  }
}
