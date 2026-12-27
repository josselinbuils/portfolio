import { pickFile } from '@/apps/shared/utils/pickFile';
import { download } from '@/platform/utils/download';

import {
  type AnnotationChanges,
  type NewAnnotation,
} from '../types/Annotation';
import { type StepId } from '../types/Document';
import { type Box, type Frame, type Point } from '../types/Geometry';
import { type PageId } from '../types/Page';
import { type ObjectPlace } from '../types/PageObject';
import { toFrame } from '../utils/frames';
import { getRedactions } from '../utils/getRedactions';
import { readPicture } from '../utils/readPicture';
import { createStepId } from './createStepId';
import { createMove, type SelectionMove } from './helpers/createMove';
import { attempt, checkPermission } from './messages';
import { type PDFApp, type Redaction, type Selection } from './PDFApp';
import { clearSelection, select } from './selectionActions';
import { finishTyping } from './typingActions';

/** Part of the page that a new picture takes at most. */
const MAX_PICTURE_PART = 0.6;
const NUDGE_DURATION_MS = 800;
const POINTS_PER_PIXEL = 72 / 96;
const SIGNATURE_HEIGHT = 48;

/** The last move made with the arrows, that the next ones go on with. */
let nudge:
  | {
      move: SelectionMove;
      selection: Selection | undefined;
      timeout: number;
      to: Frame;
    }
  | undefined;

export async function addAnnotation(
  app: PDFApp,
  pageId: PageId,
  annotation: NewAnnotation,
): Promise<number | undefined> {
  return attempt(app, async () => {
    checkPermission(app, 'canAnnotate');
    return app.engine.addAnnotation(pageId, annotation);
  });
}

export async function addNote(
  app: PDFApp,
  pageId: PageId,
  point: Point,
): Promise<void> {
  const id = await addAnnotation(app, pageId, {
    color: app.getState().styles.note,
    point,
    text: '',
    type: 'note',
  });

  if (id !== undefined) {
    app.setState({ popover: 'more', tool: 'select' });
    select(app, { ids: [id], pageId, type: 'annotations' });
  }
}

/** Removes for good what is under marked areas. */
export async function applyRedactions(
  app: PDFApp,
  redactions: Redaction[],
): Promise<void> {
  await attempt(app, async () => {
    checkPermission(app, 'canEdit');
    await app.engine.applyRedactions(redactions);
    app.setState((state) => ({
      redactions: state.redactions.filter(
        (redaction) => !redactions.includes(redaction),
      ),
      selection: undefined,
      tool: state.tool === 'read' ? 'read' : 'select',
    }));
  });
}

export async function changeAnnotations(
  app: PDFApp,
  changes: AnnotationChanges,
  stepId?: StepId,
): Promise<void> {
  const { selection } = app.getState();

  if (selection?.type === 'annotations') {
    await attempt(app, async () => {
      checkPermission(app, 'canAnnotate');
      await Promise.all(
        selection.ids.map(async (id) =>
          app.engine.changeAnnotation(selection.pageId, id, changes, stepId),
        ),
      );
    });
  }
}

export async function deleteSelected(app: PDFApp): Promise<void> {
  const { selection } = app.getState();

  if (!selection) {
    return;
  }
  await attempt(app, async () => {
    if (selection.type === 'objects') {
      checkPermission(app, 'canEdit');
      await app.engine.deleteObjects(selection.pageId, selection.ids);
    } else if (selection.type === 'fields') {
      checkPermission(app, 'canEdit');
      await app.engine.deleteFields(selection.pageId, selection.ids);
    } else {
      checkPermission(app, 'canAnnotate');
      await app.engine.deleteAnnotations(selection.pageId, selection.ids);
    }
    clearSelection(app);
  });
}

/** Ends the move made with the arrows. */
export async function endNudge(): Promise<void> {
  const last = nudge;
  nudge = undefined;
  clearTimeout(last?.timeout);
  await last?.move.end();
}

export async function insertPickedPicture(app: PDFApp): Promise<void> {
  const file = await pickFile('image/*');

  if (file) {
    await insertPicture(app, file);
  }
}

/** Centered on a point, or in the middle of what is on screen. */
export async function insertPicture(
  app: PDFApp,
  file: Blob,
  place?: { pageId: PageId; point: Point },
): Promise<void> {
  await attempt(app, async () => {
    checkPermission(app, 'canEdit');
    await finishTyping(app);
    const picture = await readPicture(file);
    const { box, pageId } = getPlace(
      app,
      {
        height: picture.height * POINTS_PER_PIXEL,
        width: picture.width * POINTS_PER_PIXEL,
      },
      place,
    );
    const id = await app.engine.insertPicture(
      pageId,
      picture.file,
      toFrame(box),
    );

    app.setState({ tool: 'select' });
    select(app, { ids: [id], pageId, type: 'objects' });
  });
}

export async function insertSignature(
  app: PDFApp,
  signature: Blob,
): Promise<void> {
  await attempt(app, async () => {
    await finishTyping(app);
    const picture = await readPicture(signature);
    const { box, pageId } = getPlace(app, {
      height: SIGNATURE_HEIGHT,
      width: (picture.width / picture.height) * SIGNATURE_HEIGHT,
    });
    const id = await addAnnotation(app, pageId, {
      box,
      picture: picture.file,
      type: 'signature',
    });

    app.setState({ signature, tool: 'select' });

    if (id !== undefined) {
      select(app, { ids: [id], pageId, type: 'annotations' });
    }
  });
}

/** Marks areas, whose content stays in the file until they are applied. */
export function markRedactions(
  { getState, setState }: PDFApp,
  pageId: PageId,
  boxes: Box[],
): void {
  const { redactions, stepCount } = getState();
  const stepId = createStepId();

  setState({
    redactions: [
      ...redactions,
      ...boxes.map((box) => ({
        box,
        id: createStepId(),
        pageId,
        stepCount,
        stepId,
      })),
    ],
  });
}

/** The next moves made shortly after belong to the same step. */
export function nudgeSelected(app: PDFApp, dx: number, dy: number): void {
  const { selection } = app.getState();

  if (!nudge || nudge.selection !== selection) {
    void endNudge();
    const move = createMove(app);

    if (!move) {
      return;
    }
    nudge = { move, selection, timeout: 0, to: move.from };
  }
  nudge.to = { ...nudge.to, x: nudge.to.x + dx, y: nudge.to.y + dy };
  nudge.move.to(nudge.to);
  clearTimeout(nudge.timeout);
  nudge.timeout = window.setTimeout(() => void endNudge(), NUDGE_DURATION_MS);
}

export async function orderSelected(
  app: PDFApp,
  place: ObjectPlace,
): Promise<void> {
  const { selection } = app.getState();

  if (selection?.type === 'objects') {
    await attempt(app, async () => {
      checkPermission(app, 'canEdit');
      await app.engine.orderObjects(selection.pageId, selection.ids, place);
    });
  }
}

/** Moves the selection to a given place, or gives it another size. */
export async function placeSelected(
  app: PDFApp,
  changes: Partial<Box>,
): Promise<void> {
  const move = createMove(app);

  if (move) {
    move.to({ ...move.from, ...changes });
    await move.end();
  }
}

export async function replacePicture(app: PDFApp): Promise<void> {
  const { selection } = app.getState();
  const file = await pickFile('image/*');

  if (file && selection?.type === 'objects') {
    await attempt(app, async () => {
      checkPermission(app, 'canEdit');
      const picture = await readPicture(file);

      await app.engine.replacePicture(
        selection.pageId,
        selection.ids[0],
        picture.file,
      );
    });
  }
}

export async function savePicture(app: PDFApp): Promise<void> {
  const { selection } = app.getState();

  if (selection?.type === 'objects') {
    await attempt(app, async () => {
      checkPermission(app, 'canCopy');
      const picture = await app.engine.getPicture(
        selection.pageId,
        selection.ids[0],
      );
      download(
        picture.type === 'image/jpeg' ? 'picture.jpg' : 'picture.png',
        picture,
      );
    });
  }
}

/** Takes out the last areas that were marked, if nothing was changed since. Returns whether there were some. */
export function undoRedactions({ getState, setState }: PDFApp): boolean {
  const { pages, redactions, stepCount } = getState();
  const last = getRedactions({ pages, redactions }).at(-1);

  if (!last || last.stepCount < stepCount) {
    return false;
  }
  setState({
    redactions: redactions.filter(({ stepId }) => stepId !== last.stepId),
  });
  return true;
}

/** Where to put something of this size, reduced if it is too large. */
function getPlace(
  app: PDFApp,
  size: { height: number; width: number },
  place?: { pageId: PageId; point: Point },
): { box: Box; pageId: PageId } {
  const visible = app.viewer.current?.getVisibleArea();
  const { pages } = app.getState();
  const pageId = place?.pageId ?? visible?.pageId;
  const page = pages.find(({ id }) => id === pageId);

  if (!page || !visible) {
    throw new Error('Open a file first.');
  }
  const scale = Math.min(
    1,
    (page.width * MAX_PICTURE_PART) / size.width,
    (page.height * MAX_PICTURE_PART) / size.height,
  );
  const height = size.height * scale;
  const width = size.width * scale;
  const { x, y } = place?.point ?? {
    x: visible.box.x + visible.box.width / 2,
    y: visible.box.y + visible.box.height / 2,
  };

  return {
    box: { height, width, x: x - width / 2, y: y - height / 2 },
    pageId: page.id,
  };
}
