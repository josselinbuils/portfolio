import { addField, getNewFieldBox } from '../../../../../store/formActions';
import { createMove } from '../../../../../store/helpers/createMove';
import {
  addAnnotation,
  markRedactions,
} from '../../../../../store/objectActions';
import { type DrawingTool, type PDFApp } from '../../../../../store/PDFApp';
import {
  getSelection,
  select,
  toSelection,
} from '../../../../../store/selectionActions';
import { isMarkTool, markText } from '../../../../../store/toolActions';
import { finishTyping, moveCaret } from '../../../../../store/typingActions';
import { type Box, type Point } from '../../../../../types/Geometry';
import { type PageInfo } from '../../../../../types/Page';
import { getDistance, mergeFrames, toBox } from '../../../../../utils/frames';
import {
  getPlaceOnScreen,
  selectText,
} from '../../../../../utils/nativeSelection';
import {
  canMove,
  findField,
  findItem,
  isSelected,
  type Item,
} from '../../../../../utils/selection';
import { getNearestOffset } from '../../../../../utils/textPlaces';
import { createDraft, type Draft } from './createDraft';

/** What the pointer does from the time it is pressed, once it has moved a little. */
export type Gesture = {
  cancel?: () => void;
  end?: () => void;
  move: (points: Point[], event: PointerEvent) => void;
};

type GestureOptions = {
  app: PDFApp;
  /** Under the pointer, in pixels around it. */
  margin: number;
  page: PageInfo;
  /** Shows what is being drawn, up to the time when the page has it. */
  setDraft: (draft: Box | Draft | undefined, end?: Promise<unknown>) => void;
};

/** A picture larger than this is rather the background of the page. */
const PICTURE_PART_MAX = 0.5;
/** The border of the new fields. */
const FIELD_LOOK = { color: '#808080', lineWidth: 1, opacity: 1 };
/** In points. */
const SHAPE_SIZE_MIN = 3;

/** `start` is where the pointer was pressed. */
export function createGesture(
  options: GestureOptions,
  start: Point,
  event: PointerEvent,
): Gesture | undefined {
  const { app, margin, page } = options;
  const { contents, selection, tool, typing } = app.getState();
  const content = contents[page.id];

  if (typing) {
    if (
      typing.pageId === page.id &&
      getDistance(mergeFrames(typing.edit.lines), start) <= margin
    ) {
      return createCaretMove(app, start);
    }
    void finishTyping(app);
  }
  if (tool === 'note' || tool === 'text') {
    return undefined;
  }
  if (tool === 'read') {
    return event.pointerType === 'touch'
      ? undefined
      : createTextSelection(app, event);
  }
  if (isMarkTool(tool)) {
    return createTextSelection(app, event, () => void markText(app, tool));
  }
  const item =
    content &&
    (tool === 'field' ? findField : findItem)(content, start, margin);

  if (tool === 'redact') {
    return item?.type === 'objects' && item.object.type === 'text'
      ? createTextSelection(app, event, () => void markText(app, tool))
      : createArea(options, start);
  }
  if (tool !== 'field' && tool !== 'select') {
    return createDrawing(options, tool, start);
  }
  const isOnSelection =
    (event.target as Element).closest('[data-selection]') !== null ||
    (item && isSelected(selection, page.id, item));

  if (isOnSelection && getSelection(app).some(canMove)) {
    return createSelectionMove(app, start);
  }
  if (tool === 'field') {
    return item
      ? createSelectionMove(app, start, () =>
          select(app, toSelection(page.id, item)),
        )
      : createFieldDrawing(options, start);
  }
  // A finger scrolls, and selects the text with a long press
  if (event.pointerType === 'touch') {
    return undefined;
  }
  return item && isMovedAtOnce(item, page)
    ? createSelectionMove(app, start, () =>
        select(app, toSelection(page.id, item)),
      )
    : createTextSelection(app, event);
}

function createArea(
  { app, page, setDraft }: GestureOptions,
  start: Point,
): Gesture {
  let box: Box | undefined;

  return {
    cancel: () => setDraft(undefined),
    end: () => {
      setDraft(undefined);

      if (box && Math.min(box.height, box.width) >= SHAPE_SIZE_MIN) {
        markRedactions(app, page.id, [box]);
      }
    },
    move: (points) => {
      box = toBox(start, points[points.length - 1]);
      setDraft(box);
    },
  };
}

/** Selects the letters of the text being edited. */
function createCaretMove(app: PDFApp, start: Point): Gesture {
  const getOffset = (point: Point) =>
    getNearestOffset(app.getState().typing?.edit.lines ?? [], point);
  const startOffset = getOffset(start);

  moveCaret(app, startOffset);

  return {
    move: (points) =>
      moveCaret(app, getOffset(points[points.length - 1]), startOffset),
  };
}

function createDrawing(
  { app, page, setDraft }: GestureOptions,
  tool: DrawingTool,
  start: Point,
): Gesture {
  const allPoints = [start];
  let draft: Draft | undefined;

  return {
    cancel: () => setDraft(undefined),
    end: () => {
      if (!draft) {
        return;
      }
      const isDrawn = addAnnotation(app, page.id, draft);
      setDraft(draft, isDrawn);

      // The pen goes on, and the shapes are rather adjusted
      if (tool !== 'ink') {
        void isDrawn.then((id) => {
          if (id !== undefined) {
            app.setState({ tool: 'select' });
            select(app, { ids: [id], pageId: page.id, type: 'annotations' });
          }
        });
      }
    },
    move: (points, { shiftKey }) => {
      allPoints.push(...points);
      draft = createDraft(
        tool,
        app.getState().styles.drawing,
        [...allPoints],
        shiftKey,
      );
      setDraft(draft);
    },
  };
}

function createFieldDrawing(
  { app, page, setDraft }: GestureOptions,
  start: Point,
): Gesture {
  let draft: Draft | undefined;

  return {
    cancel: () => setDraft(undefined),
    end: () => {
      if (draft && 'box' in draft) {
        const { height, width } = draft.box;
        const isLarge = Math.min(height, width) >= SHAPE_SIZE_MIN;

        setDraft(
          draft,
          addField(
            app,
            page,
            isLarge ? draft.box : getNewFieldBox(app, page, start),
          ),
        );
      }
    },
    move: (points, { shiftKey }) => {
      const { type } = app.getState().styles.field;
      const isSquare = type === 'checkbox' || type === 'radio' || shiftKey;

      draft = createDraft(
        'rectangle',
        FIELD_LOOK,
        [start, points[points.length - 1]],
        isSquare,
      );
      setDraft(draft);
    },
  };
}

function createSelectionMove(
  app: PDFApp,
  start: Point,
  prepare?: () => void,
): Gesture {
  let move: ReturnType<typeof createMove>;

  return {
    cancel: () => void move?.cancel(),
    end: () => void move?.end(),
    move: (points, { shiftKey }) => {
      if (!move) {
        prepare?.();
        move = createMove(app);
      }
      const last = points[points.length - 1];
      const dx = last.x - start.x;
      const dy = last.y - start.y;
      const isHorizontal = Math.abs(dx) > Math.abs(dy);

      move?.to({
        ...move.from,
        x: move.from.x + (shiftKey && !isHorizontal ? 0 : dx),
        y: move.from.y + (shiftKey && isHorizontal ? 0 : dy),
      });
    },
  };
}

function createTextSelection(
  app: PDFApp,
  event: PointerEvent,
  end?: () => void,
): Gesture {
  const start = getPlaceOnScreen(app, { x: event.clientX, y: event.clientY });

  if (!start) {
    app.setState({
      hint: undefined,
      message: end && {
        isError: false,
        text: 'This page has no text to mark.',
      },
    });
  }
  return {
    cancel: () => document.getSelection()?.empty(),
    end,
    move: (_, { clientX, clientY }) => {
      const place = getPlaceOnScreen(app, { x: clientX, y: clientY });

      if (start && place) {
        selectText(app, start, place);
      }
    },
  };
}

function isMovedAtOnce(item: Item, page: PageInfo): boolean {
  if (item.type !== 'objects') {
    return canMove(item);
  }
  const { frame, object } = item;

  return (
    object.type === 'picture' &&
    frame.height * frame.width < PICTURE_PART_MAX * page.height * page.width
  );
}
