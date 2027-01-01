import { followPointer } from '@/apps/shared/utils/followPointer';
import { MouseButton } from '@/platform/constants';

export type Drag = {
  onEnd: () => void;
  /** Once it starts to move, or once the finger has stayed long enough. */
  onLift?: () => void;
  /** Distance from the start, in pixels. */
  onMove: (distance: number, event: PointerEvent) => void;
  onTap?: () => void;
};

const HOLD_MS = 320;
/** In pixels. */
const MOVE_MIN = 5;

/** `hasToHold` lets a finger scroll, unless it stays in place first. */
export function startDrag(
  downEvent: PointerEvent,
  { onEnd, onLift, onMove, onTap }: Drag,
  hasToHold = false,
): void {
  if (downEvent.button !== MouseButton.Left) {
    return;
  }
  let hasMoved = false;
  let isLifted = false;
  let isTap = true;
  const lift = () => {
    isLifted = true;
    isTap = false;
    onLift?.();
  };
  const timer = hasToHold ? setTimeout(lift, HOLD_MS) : undefined;

  downEvent.currentTarget!.addEventListener(
    'pointercancel',
    () => {
      isTap = false;
    },
    { once: true },
  );

  followPointer(
    downEvent,
    (event) => {
      const x = event.clientX - downEvent.clientX;

      hasMoved ||= Math.hypot(x, event.clientY - downEvent.clientY) >= MOVE_MIN;

      if (!hasMoved) {
        return;
      }
      isTap = false;

      if (!isLifted && hasToHold) {
        clearTimeout(timer);
        return;
      }
      if (!isLifted) {
        lift();
      }
      onMove(x, event);
    },
    () => {
      clearTimeout(timer);

      if (isLifted) {
        onEnd();
      } else if (isTap) {
        onTap?.();
      }
    },
  );
}
