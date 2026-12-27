import { type Gesture } from '../types/ToolDescriptor';
import { type Position } from '../utils/getPositionInCanvas';

/** A second finger that lands later than this no longer drops what the first one draws. */
const DROP_MS = 300;
/** The hand can touch the screen while a stylus goes from a stroke to the next. */
const PEN_QUIET_MS = 500;
/** A pointer that moves less is held still. */
const SLOP_PX: Record<string, number> = { pen: 3, touch: 10 };

export type Pinch = { from: Position; ratio: number; to: Position };

type Press = {
  downEvent: PointerEvent;
  gesture?: Gesture;
  hasMoved: boolean;
  isWaiting: boolean;
};

/** Gives one pointer at a time to the current tool, and two fingers to the view. */
export function trackPointers({
  onPinch,
  onStart,
  startsAtOnce,
}: {
  onPinch: (pinch: Pinch) => void;
  onStart: (event: PointerEvent) => Gesture | undefined;
  startsAtOnce: (event: PointerEvent) => boolean;
}) {
  const fingers = new Map<number, Position>();
  let lastPenTime = -Infinity;
  let press: Press | undefined;

  function drop(): void {
    press?.gesture?.cancel?.();
    press = undefined;
  }

  /** Returns whether the finger is for the tool. */
  function addFinger(event: PointerEvent): boolean {
    const { isPrimary, pointerId, timeStamp } = event;
    const isPalm =
      timeStamp - lastPenTime < PEN_QUIET_MS ||
      (press !== undefined && press.downEvent.pointerType !== 'touch');

    if (isPrimary) {
      // The release of the ones before was missed
      fingers.clear();

      if (press?.downEvent.pointerType === 'touch') {
        drop();
      }
    }
    if (
      isPalm ||
      fingers.size === 2 ||
      (press?.hasMoved && timeStamp - press.downEvent.timeStamp > DROP_MS)
    ) {
      return false;
    }
    fingers.set(pointerId, toPosition(event));

    if (fingers.size === 2) {
      drop();
    }
    return fingers.size === 1;
  }

  function notePen({ pointerType, timeStamp }: PointerEvent): void {
    if (pointerType === 'pen') {
      lastPenTime = timeStamp;
    }
  }

  return {
    cancel: ({ pointerId }: PointerEvent): void => {
      fingers.delete(pointerId);

      if (pointerId === press?.downEvent.pointerId) {
        drop();
      }
    },
    down: (event: PointerEvent, isOnImage: boolean): void => {
      if (event.pointerType === 'touch') {
        if (!addFinger(event)) {
          return;
        }
      } else if (fingers.size > 0) {
        // The hand has landed before the stylus
        drop();
        fingers.clear();
      }
      if (isOnImage && !press) {
        const isWaiting = !startsAtOnce(event);

        press = {
          downEvent: event,
          gesture: isWaiting ? undefined : onStart(event),
          hasMoved: false,
          isWaiting,
        };
      }
    },
    move: (event: PointerEvent): void => {
      const { pointerId, pointerType } = event;

      notePen(event);

      if (fingers.has(pointerId)) {
        const before = measure(fingers);

        fingers.set(pointerId, toPosition(event));

        if (fingers.size === 2) {
          const { center, distance } = measure(fingers);

          onPinch({
            from: before.center,
            ratio: distance / before.distance,
            to: center,
          });
          return;
        }
      }
      if (pointerId !== press?.downEvent.pointerId) {
        return;
      }
      if (!press.hasMoved) {
        const { clientX, clientY } = press.downEvent;

        press.hasMoved =
          Math.hypot(event.clientX - clientX, event.clientY - clientY) >=
          (SLOP_PX[pointerType] ?? 0);

        if (press.hasMoved && press.isWaiting) {
          press.gesture = onStart(press.downEvent);
          press.isWaiting = false;
        }
      }
      press.gesture?.move?.(event);
    },
    up: (event: PointerEvent): void => {
      notePen(event);
      fingers.delete(event.pointerId);

      if (event.pointerId !== press?.downEvent.pointerId) {
        return;
      }
      const { downEvent, gesture, isWaiting } = press;

      press = undefined;

      if (isWaiting) {
        // A tap stays where it began
        onStart(downEvent)?.end?.(downEvent);
      } else {
        gesture?.end?.(event);
      }
    },
  };
}

function measure(fingers: Map<number, Position>): {
  center: Position;
  distance: number;
} {
  const [first, second = first] = [...fingers.values()];

  return {
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.max(Math.hypot(first.x - second.x, first.y - second.y), 1),
  };
}

function toPosition({ clientX, clientY }: PointerEvent): Position {
  return { x: clientX, y: clientY };
}
