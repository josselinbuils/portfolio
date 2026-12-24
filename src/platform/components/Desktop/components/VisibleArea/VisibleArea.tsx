import { type FunctionComponent } from 'preact';
import { Suspense } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';

import { useEventListener } from '@/platform/hooks/useEventListener';
import { type Position } from '@/platform/interfaces/Position';
import { type Size } from '@/platform/interfaces/Size';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import { getRefElementSize } from '@/platform/utils/getRefElementSize';
import { lazy } from '@/platform/utils/lazy';

import { CursorDelayedLoader } from '../../../CursorDelayedLoader/CursorDelayedLoader';
import classes from './VisibleArea.module.css';
import { Windows } from './Windows';

const Selection = lazy(async () => (await import('./Selection')).Selection);

export const VisibleArea: FunctionComponent = () => {
  const [selectionStartPosition, setSelectionStartPosition] =
    useState<Position<number>>();
  const [visibleAreaSize, setVisibleAreaSize] = useState<Size>();
  const visibleAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new ResizeObserver(() =>
      setVisibleAreaSize(getRefElementSize(visibleAreaRef)),
    );
    observer.observe(visibleAreaRef.current!);
    return () => observer.disconnect();
  }, []);

  useEventListener(
    'mouseup',
    () => setSelectionStartPosition(undefined),
    !!selectionStartPosition,
  );

  const mouseDownHandler = (downEvent: MouseEvent) => {
    if (downEvent.target !== visibleAreaRef.current) {
      return;
    }
    windowManager.unselectAllWindows();
    setSelectionStartPosition({
      x: downEvent.clientX,
      y: downEvent.clientY,
    });
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={classes.visibleArea}
      onMouseDown={mouseDownHandler}
      ref={visibleAreaRef}
    >
      <Windows visibleAreaSize={visibleAreaSize} />
      {!!selectionStartPosition && (
        <Suspense fallback={<CursorDelayedLoader />}>
          <Selection startPosition={selectionStartPosition} />
        </Suspense>
      )}
    </div>
  );
};
