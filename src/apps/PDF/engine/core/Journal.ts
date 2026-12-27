import { type StepId } from '../../types/Document';
import { type PageId } from '../../types/Page';

export type Change = {
  /** The ones to draw and to read again. */
  pages: PageId[];
  redo: () => void;
  undo: () => void;
};

type Step = {
  changes: Change[];
  id: StepId | undefined;
};

const MAX_STEPS = 100;

/** Everything that was changed in the document, whatever its kind. */
export class Journal {
  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get isChanged(): boolean {
    return this.last !== this.saved;
  }

  /** Of those that are not undone. */
  get stepCount(): number {
    return this.forgottenCount + this.past.length;
  }

  /** Steps that are too old to be undone. */
  private forgottenCount = 0;

  private future: Step[] = [];

  /** The last step that is too old to be undone. */
  private oldest?: Step;

  private readonly past: Step[] = [];

  private saved?: Step;

  private get last(): Step | undefined {
    return this.past.at(-1) ?? this.oldest;
  }

  constructor(
    private readonly onChange: (pages: PageId[]) => void,
    private readonly isMemoryLow: () => boolean,
  ) {}

  /**
   * Makes the change, by calling its `redo`, and records it. Nothing is
   * recorded if it throws, so it has to do it before it changes anything.
   * Refused while the document can still be saved: a full memory loses it.
   */
  apply(change: Change, id?: StepId): void {
    if (this.isMemoryLow()) {
      throw new Error(
        'The app has too little memory left for this file. Save it, then open it again to go on.',
      );
    }
    change.redo();

    const step = this.past.at(-1);
    this.future = [];

    if (step && id !== undefined && step.id === id && step !== this.saved) {
      step.changes.push(change);
    } else {
      this.past.push({ changes: [change], id });
    }
    if (this.past.length > MAX_STEPS) {
      this.oldest = this.past.shift();
      this.forgottenCount++;
    }
    this.onChange(change.pages);
  }

  /** The document is now the same as its file. */
  markSaved(): void {
    this.saved = this.last;
    this.onChange([]);
  }

  redo(): void {
    const step = this.future.pop();

    if (step) {
      step.changes.forEach(({ redo }) => redo());
      this.past.push(step);
      this.onChange(getPages(step));
    }
  }

  undo(): void {
    const step = this.past.pop();

    if (step) {
      step.changes.toReversed().forEach(({ undo }) => undo());
      this.future.push(step);
      this.onChange(getPages(step));
    }
  }
}

function getPages({ changes }: Step): PageId[] {
  return [...new Set(changes.flatMap(({ pages }) => pages))];
}
