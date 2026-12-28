const MAX_DURATION_MS = 400;
const MAX_MOVE = 8; // In pixels

/** Tells when a finger only tapped: no drag, no long press, no other finger. */
export function startTap(downEvent: PointerEvent, onTap: () => void): void {
  const { clientX, clientY, isPrimary, pointerId, pointerType, timeStamp } =
    downEvent;

  if (!isPrimary || pointerType === 'mouse') {
    return;
  }
  const abortController = new AbortController();
  const { signal } = abortController;

  const followFinger = (event: PointerEvent) => {
    const isSame = event.pointerId === pointerId;
    const move = Math.hypot(event.clientX - clientX, event.clientY - clientY);

    if (!isSame || move > MAX_MOVE || event.type === 'pointercancel') {
      abortController.abort();
    } else if (event.type === 'pointerup') {
      abortController.abort();

      if (event.timeStamp - timeStamp < MAX_DURATION_MS) {
        onTap();
      }
    }
  };

  for (const type of [
    'pointercancel',
    'pointerdown',
    'pointermove',
    'pointerup',
  ] as const) {
    window.addEventListener(type, followFinger, { signal });
  }
}
