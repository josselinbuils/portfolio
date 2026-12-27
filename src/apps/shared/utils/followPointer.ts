/**
 * Follows a pointer until its release, even out of its element. The callback
 * returns whether it has to be called again on the next frame without any move.
 */
export function followPointer(
  downEvent: PointerEvent,
  onMove: (event: PointerEvent) => boolean | void,
  onEnd?: () => void,
): void {
  const { pointerId } = downEvent;
  const element = downEvent.currentTarget as HTMLElement;
  let frame = 0;

  const handleMove = (event: PointerEvent) => {
    cancelAnimationFrame(frame);

    if (onMove(event)) {
      frame = requestAnimationFrame(() => handleMove(event));
    }
  };

  const handleEnd = () => {
    cancelAnimationFrame(frame);
    element.removeEventListener('pointermove', handleMove);
    element.removeEventListener('lostpointercapture', handleEnd);
    onEnd?.();
  };

  element.setPointerCapture(pointerId);
  element.addEventListener('pointermove', handleMove);
  element.addEventListener('lostpointercapture', handleEnd);
}
