import { type Frame } from '../../types/Geometry';
import { keepLatest } from '../../utils/keepLatest';
import { canMove, getSelectionFrame } from '../../utils/selection';
import { createStepId } from '../createStepId';
import { attempt, checkPermission } from '../messages';
import { type PDFApp } from '../PDFApp';
import { getSelection } from '../selectionActions';
import { transformBox } from './transformBox';

export type SelectionMove = {
  /** Puts the selection back where it was. */
  cancel: () => Promise<void>;
  /** Leaves the selection where it is now. */
  end: () => Promise<void>;
  /** Where the selection was at the start. */
  from: Frame;
  to: (frame: Frame) => void;
};

/** Moves and resizes the selection, in a single step whatever the number of moves. */
export function createMove(app: PDFApp): SelectionMove | undefined {
  const { engine, getState, setState } = app;
  const { selection } = getState();
  const items = getSelection(app).filter(canMove);
  const from = getSelectionFrame(items);

  if (!from || !selection) {
    return undefined;
  }
  const { pageId } = selection;
  const stepId = createStepId();
  let current = from;
  let isApplied = false;
  /** Refused or canceled. */
  let isStopped = false;

  async function transform(to: Frame): Promise<void> {
    if (selection?.type === 'objects') {
      checkPermission(app, 'canEdit');
      await engine.transformObjects(pageId, selection.ids, current, to, stepId);
      current = to;
      return;
    }
    checkPermission(
      app,
      selection?.type === 'fields' ? 'canEdit' : 'canAnnotate',
    );

    for (const item of items) {
      if (item.type === 'fields' && from) {
        const { box, widgetId } = item.field;

        await engine.changeField(
          pageId,
          widgetId,
          { box: transformBox(box, from, to) },
          stepId,
        );
      } else if (item.type === 'annotations' && from) {
        const { box, id } = item.annotation;

        await engine.changeAnnotation(
          pageId,
          id,
          { box: transformBox(box, from, to) },
          stepId,
        );
      }
    }
  }

  const applyLatest = keepLatest(async (to: Frame) => {
    if (!isStopped) {
      const isDone = await attempt(app, async () => {
        await transform(to);
        return true;
      });
      isApplied ||= isDone === true;
      isStopped ||= !isDone;
    }
  });
  let last = Promise.resolve();

  return {
    cancel: async () => {
      isStopped = true;
      await last;

      if (isApplied) {
        await attempt(app, async () => engine.undo());
      }
      setState({ move: undefined });
    },
    end: async () => {
      await last;
      const { contents, move, pages } = getState();

      // Otherwise it stays there until the page is read again
      setState({
        move:
          isStopped ||
          contents[pageId]?.version ===
            pages.find(({ id }) => id === pageId)?.version
            ? undefined
            : move && { ...move, isOver: true },
      });
    },
    from,
    to: (to) => {
      if (!isStopped) {
        setState({ move: { isOver: false, pageId, to } });
        last = applyLatest(to);
      }
    },
  };
}
