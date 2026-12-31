import { type TargetedPointerEvent } from 'preact';
import { useRef } from 'preact/hooks';

import { useCADStore } from '../../../store/useCADStore';
import { isTouch } from '../../../utils/isTouch';
import { type SketchEditor } from './useSketchEditor';

type Fingers = {
  /** Last event of each finger on the view. */
  events: Map<number, PointerEvent>;
  /** Whether nothing else is under the first one. */
  isOnCanvas: boolean;
  isPinching: boolean;
  undo: () => void;
};

type ViewEvent = TargetedPointerEvent<HTMLDivElement>;

/**
 * Lets two fingers move the view, whatever they touch in it. What the first one
 * had begun is undone, and nothing else begins until both are lifted.
 */
export function useFingers({ saveDrawing }: SketchEditor) {
  const fingersRef = useRef<Fingers>({
    events: new Map(),
    isOnCanvas: false,
    isPinching: false,
    undo: () => undefined,
  });

  /** What comes next is undone if another finger lands. */
  function saveState(): void {
    const {
      draft,
      editedSize,
      message,
      section,
      selectedConstraintIndex,
      selectedEntities,
    } = useCADStore.getState();
    const restoreDrawing = saveDrawing();

    fingersRef.current.undo = () => {
      useCADStore.setState({
        draft,
        editedSize,
        message,
        section,
        selectedConstraintIndex,
        selectedEntities,
      });
      restoreDrawing();
    };
  }

  function handlePointerDown(event: ViewEvent): void {
    const { current: fingers } = fingersRef;
    const { events } = fingers;

    // The other events are the ones given to the canvas
    if (!isTouch(event) || !event.isTrusted) {
      return;
    }
    if (event.isPrimary) {
      events.clear();
    }
    events.set(event.pointerId, event);
    const canvas = event.currentTarget.querySelector('canvas')!;

    if (events.size === 1) {
      fingers.isOnCanvas =
        document.elementFromPoint(event.clientX, event.clientY) === canvas;
      fingers.isPinching = false;
      saveState();

      // Chrome gives it to a button that is close, such as the icon next to a point
      if (fingers.isOnCanvas) {
        giveToCanvas(event, canvas);
      }
      return;
    }
    if (!fingers.isPinching) {
      const [firstEvent] = events.values();

      fingers.isPinching = true;
      fingers.undo();
      giveToCanvas(firstEvent, canvas);
    }
    giveToCanvas(event, canvas);
  }

  function handlePointerEnd({ pointerId }: ViewEvent): void {
    fingersRef.current.events.delete(pointerId);
  }

  return {
    handlers: {
      onClickCapture: (event: ViewEvent) => {
        if (isTouch(event) && fingersRef.current.isOnCanvas) {
          event.stopPropagation();
        }
      },
      onPointerCancelCapture: (event: ViewEvent) => {
        const { current: fingers } = fingersRef;

        if (isTouch(event) && !fingers.isPinching) {
          fingers.isPinching = true;
          fingers.undo();
        }
        handlePointerEnd(event);
      },
      onPointerDownCapture: handlePointerDown,
      onPointerMoveCapture: (event: ViewEvent) => {
        const { events } = fingersRef.current;

        // The areas to grab are larger without it
        event.currentTarget.toggleAttribute('data-precise', !isTouch(event));

        if (events.has(event.pointerId)) {
          events.set(event.pointerId, event);
        }
      },
      onPointerUpCapture: handlePointerEnd,
    },
    isPinching: (event: PointerEvent) =>
      isTouch(event) && fingersRef.current.isPinching,
    saveState,
  };
}

/** The canvas then follows a finger that is on something else, such as an arrow. */
function giveToCanvas(event: PointerEvent, canvas: HTMLCanvasElement): void {
  if (event.target !== canvas) {
    event.stopPropagation();
    canvas.setPointerCapture(event.pointerId);
    canvas.dispatchEvent(new PointerEvent('pointerdown', event));
  }
}
