import { type RefObject } from 'preact';
import { useCallback, useRef, useState } from 'preact/hooks';

import {
  addField,
  fillField,
  getNewFieldBox,
} from '../../../../../store/formActions';
import { addNote } from '../../../../../store/objectActions';
import { usePDFApp } from '../../../../../store/PDFApp';
import {
  clearSelection,
  editSelectedText,
  select,
  toggleSelection,
  toSelection,
} from '../../../../../store/selectionActions';
import { setGesture } from '../../../../../store/toolActions';
import { createText, moveCaret } from '../../../../../store/typingActions';
import { type Box, type Point } from '../../../../../types/Geometry';
import { type PageInfo } from '../../../../../types/Page';
import { selectWordOnScreen } from '../../../../../utils/nativeSelection';
import {
  findField,
  findItem,
  getId,
  type Item,
} from '../../../../../utils/selection';
import {
  getLinesText,
  getNearestOffset,
} from '../../../../../utils/textPlaces';
import { type Draft } from '../helpers/createDraft';
import { createGesture, type Gesture } from '../helpers/createGesture';

export type ShownDraft = { id: number; isDone: boolean; shape: Box | Draft };

const DOUBLE_CLICK_MS = 450;
/** In pixels. */
const MARGIN = 3;
const TOUCH_MARGIN = 10;

type Press = {
  event: PointerEvent;
  /** Without one, the pointer does nothing until it is released. */
  gesture: Gesture | undefined;
  hasMoved: boolean;
  point: Point;
};

export function usePagePointer(
  page: PageInfo,
  elementRef: RefObject<HTMLElement | null>,
) {
  const app = usePDFApp();
  const [drafts, setDrafts] = useState<ShownDraft[]>([]);
  const [hovered, setHovered] = useState<Item>();
  const draftIdRef = useRef(0);
  const lastClickRef = useRef({ point: { x: 0, y: 0 }, time: 0 });
  const pressRef = useRef<Press>(undefined);

  /** The ones that the page now shows by itself. */
  const clearDrafts = useCallback(
    () =>
      setDrafts((current) =>
        current.some(({ isDone }) => isDone)
          ? current.filter(({ isDone }) => !isDone)
          : current,
      ),
    [],
  );

  function getScale(): number {
    return (
      (elementRef.current?.getBoundingClientRect().width ?? page.width) /
      page.width
    );
  }

  function toPoint({ clientX, clientY }: MouseEvent): Point {
    const { left = 0, top = 0 } =
      elementRef.current?.getBoundingClientRect() ?? {};
    const scale = getScale();

    return { x: (clientX - left) / scale, y: (clientY - top) / scale };
  }

  function getMargin(event: MouseEvent): number {
    return (isTouch(event) ? TOUCH_MARGIN : MARGIN) / getScale();
  }

  function getItem(event: MouseEvent, isTextFirst = false): Item | undefined {
    const content = app.getState().contents[page.id];

    if (!content) {
      return undefined;
    }
    const { tool } = app.getState();

    if (tool === 'field') {
      return findField(content, toPoint(event), getMargin(event));
    }
    return findItem(
      tool === 'read'
        ? {
            ...content,
            annotations: content.annotations.filter(({ text }) => text),
          }
        : content,
      toPoint(event),
      getMargin(event),
      isTextFirst,
    );
  }

  function setDraft(
    id: number,
    shape: Box | Draft | undefined,
    end?: Promise<unknown>,
  ): void {
    const update = (isDone: boolean, newShape = shape) =>
      setDrafts((current) => [
        ...current.filter((draft) => draft.id !== id),
        ...(newShape ? [{ id, isDone, shape: newShape }] : []),
      ]);

    update(false);
    void end?.then((result) =>
      // Refused when there is no result
      result === undefined
        ? setDrafts((current) => current.filter((draft) => draft.id !== id))
        : update(true),
    );
  }

  function handlePointerDown(event: PointerEvent): void {
    if (!event.isPrimary) {
      // A second finger zooms
      handlePointerCancel();
      return;
    }
    if (event.button !== 0 || isOnField(event)) {
      return;
    }
    const point = toPoint(event);
    const draftId = ++draftIdRef.current;

    app.setState({ message: undefined, openNote: undefined });

    if (document.activeElement !== app.typingField.current) {
      app.viewer.current?.focus();
    }
    if (
      !isTouch(event) &&
      !event.shiftKey &&
      // Emptying the caret of the field makes Chrome scroll back to it
      document.getSelection()?.isCollapsed === false
    ) {
      document.getSelection()?.empty();
    }
    pressRef.current = {
      event,
      gesture: createGesture(
        {
          app,
          margin: getMargin(event),
          page,
          setDraft: (shape, end) => setDraft(draftId, shape, end),
        },
        point,
        event,
      ),
      hasMoved: false,
      point,
    };
  }

  function handlePointerMove(event: PointerEvent): void {
    const press = pressRef.current;

    if (!press) {
      if (!isTouch(event) && event.buttons === 0) {
        const item = ['field', 'read', 'select'].includes(app.getState().tool)
          ? getItem(event)
          : undefined;

        if (getKey(item) !== getKey(hovered)) {
          setHovered(item);
        }
      }
      return;
    }
    if (!press.gesture || event.pointerId !== press.event.pointerId) {
      return;
    }
    if (!press.hasMoved) {
      const distance = Math.hypot(
        event.clientX - press.event.clientX,
        event.clientY - press.event.clientY,
      );

      if (distance < (isTouch(event) ? TOUCH_MARGIN : MARGIN)) {
        return;
      }
      press.hasMoved = true;
      setGesture(app, () => {
        press.gesture?.cancel?.();
        press.gesture = undefined;
      });
      setHovered(undefined);
      elementRef.current?.setPointerCapture(event.pointerId);
    }
    const events = event.getCoalescedEvents();
    press.gesture.move(
      (events.length > 0 ? events : [event]).map(toPoint),
      event,
    );
  }

  function handlePointerUp(): void {
    setGesture(app);

    if (pressRef.current?.hasMoved) {
      pressRef.current.gesture?.end?.();
    }
    // The click that comes just after still needs it
    setTimeout(() => {
      pressRef.current = undefined;
    });
  }

  function handlePointerCancel(): void {
    setGesture(app);
    pressRef.current?.gesture?.cancel?.();
    pressRef.current = undefined;
  }

  function handleClick(event: MouseEvent): void {
    const { selection, tool, typing } = app.getState();
    const point = toPoint(event);
    const last = lastClickRef.current;
    const isDouble =
      event.timeStamp - last.time < DOUBLE_CLICK_MS &&
      Math.hypot(point.x - last.point.x, point.y - last.point.y) * getScale() <
        2 * TOUCH_MARGIN;

    if (pressRef.current?.hasMoved || isOnField(event)) {
      return;
    }
    lastClickRef.current = { point, time: event.timeStamp };

    if (typing) {
      if (isDouble) {
        selectWord(point);
      }
    } else if (tool === 'read') {
      readAt(event, isDouble);
    } else if (tool === 'note') {
      void addNote(app, page.id, point);
    } else if (
      tool === 'select' &&
      selection?.type === 'fields' &&
      (event.target as Element).closest('[data-selection]')
    ) {
      fillFieldAt(point);
    } else if (['field', 'select', 'text'].includes(tool)) {
      clickContent(event, point, isDouble);
    }
  }

  /** Shows the text of a note, or selects a word. */
  function readAt(event: MouseEvent, isDouble: boolean): void {
    const item = getItem(event);

    if (item?.type === 'annotations') {
      app.setState({ openNote: { id: item.annotation.id, pageId: page.id } });
    } else if (isDouble) {
      selectWordOnScreen(app, { x: event.clientX, y: event.clientY });
    }
  }

  function clickContent(
    event: MouseEvent,
    point: Point,
    isDouble: boolean,
  ): void {
    const { selection, tool } = app.getState();
    const item = getItem(event, isDouble || tool === 'text');
    const isText = item?.type === 'objects' && item.object.type === 'text';

    if (tool === 'text' && !isText) {
      void createText(app, page.id, point);
    } else if (tool === 'field' && !item && !selection) {
      void addField(app, page, getNewFieldBox(app, page, point));
    } else if (!item) {
      clearSelection(app);
    } else if (event.shiftKey) {
      toggleSelection(app, page.id, toSelection(page.id, item));
    } else {
      const newSelection = toSelection(page.id, item);

      if (
        selection?.pageId !== page.id ||
        selection.type !== newSelection.type ||
        selection.ids.length > 1 ||
        selection.ids[0] !== newSelection.ids[0]
      ) {
        select(app, newSelection);
      }
      if (isText && (isDouble || tool === 'text')) {
        app.setState({ tool: 'select' });
        void editSelectedText(app, { point });
      } else if (
        isDouble ||
        (item.type === 'annotations' && item.annotation.type === 'note')
      ) {
        app.setState({ popover: 'more' });
      }
    }
  }

  /** What was just added or moved is in front of the field. */
  function fillFieldAt(point: Point): void {
    const content = app.getState().contents[page.id];
    const item = content && findField(content, point, 0);

    if (item) {
      fillField(app, item.field);
    }
  }

  function selectWord(point: Point): void {
    const lines = app.getState().typing?.edit.lines;

    if (lines) {
      const offset = getNearestOffset(lines, point);
      const text = getLinesText(lines);
      const start = text.slice(0, offset).search(/\S*$/);
      const end = offset + (/^\S*/.exec(text.slice(offset))?.[0].length ?? 0);

      moveCaret(app, end, start);
    }
  }

  return {
    clearDrafts,
    drafts,
    hovered,
    pointerProps: {
      onClick: handleClick,
      // Otherwise the browser would select the text and move the focus by itself
      onMouseDown: (event: MouseEvent) => {
        if (!isOnField(event)) {
          event.preventDefault();
        }
      },
      onPointerCancel: handlePointerCancel,
      onPointerDown: handlePointerDown,
      onPointerLeave: () => setHovered(undefined),
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
    },
    toPoint,
  };
}

function getKey(item: Item | undefined): string {
  return item ? `${item.type} ${getId(item)}` : '';
}

/** They are over the page, and have the pointer for themselves. */
function isOnField({ target }: MouseEvent): boolean {
  return (
    (target as Element).closest('button, input, select, textarea') !== null
  );
}

function isTouch(event: MouseEvent): boolean {
  return (event as PointerEvent).pointerType === 'touch';
}
