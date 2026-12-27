import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { useEventListener } from '@/platform/hooks/useEventListener';

import { useDrawStore } from '../../tools/draw/useDrawStore';
import classes from './BrushCursor.module.css';

/** Circle of the size of the stroke that follows the pointer over its parent. */
export const BrushCursor: FunctionComponent<{ zoom: number }> = ({ zoom }) => {
  const cursorRef = useRef<HTMLDivElement>(null);
  const size = useDrawStore((state) => state.lineWidth * zoom);

  function hide() {
    cursorRef.current!.style.visibility = 'hidden';
  }

  useEventListener('pointermove', ({ buttons, clientX, clientY, target }) => {
    const cursor = cursorRef.current!;
    const parent = cursor.parentElement!;
    const { left, top } = parent.getBoundingClientRect();

    // A stroke can go out of the image
    if (buttons === 0) {
      cursor.style.visibility = parent.contains(target as Node)
        ? 'visible'
        : 'hidden';
    }
    cursor.style.left = `${clientX - left}px`;
    cursor.style.top = `${clientY - top}px`;
  });

  // Nothing is over the screen before nor after a finger
  useEventListener('pointerdown', ({ pointerType }) => {
    if (pointerType === 'touch') {
      hide();
    }
  });

  // A stylus that goes away from the screen
  useEventListener('pointerout', ({ pointerType, relatedTarget }) => {
    if (pointerType === 'pen' && !relatedTarget) {
      hide();
    }
  });

  return (
    <div
      className={classes.brushCursor}
      ref={cursorRef}
      style={{ height: size, margin: -size / 2, width: size }}
    />
  );
};
