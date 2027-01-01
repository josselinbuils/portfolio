import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

import { useZoomGestures } from '@/apps/shared/hooks/useZoomGestures';
import { followPointer } from '@/apps/shared/utils/followPointer';
import { useElementSize } from '@/platform/hooks/useElementSize';

import { pause, seek, select } from '../../store/filmActions';
import { useFilm, useVideoApp } from '../../store/VideoApp';
import { formatSeconds } from '../../utils/formatTime';
import { getFilmLength } from '../../utils/places';
import { ClipLane } from './components/ClipLane';
import { MusicLane } from './components/MusicLane';
import { TextLane } from './components/TextLane';
import { getTicks } from './helpers/getTicks';
import classes from './Timeline.module.css';

export type TimelineProps = {
  /** With little height. */
  isCompact?: boolean;
  isPhone?: boolean;
};

/** In pixels per second. */
const SCALES = { fitMax: 80, max: 300, phone: 54, phoneMin: 6 };

/**
 * On a computer, the whole film fits in the window until it is zoomed. On a
 * phone, it scrolls under a line that stays in the middle.
 */
export const Timeline: FunctionComponent<TimelineProps> = ({
  isCompact = false,
  isPhone = false,
}) => {
  const app = useVideoApp();
  /** What stays under the pointer once the scale has changed. */
  const anchorRef = useRef<{ time: number; x: number }>(undefined);
  const headRef = useRef<HTMLElement>(null);
  const isHeldRef = useRef(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const duration = useFilm(getFilmLength);
  const [width] = useElementSize(scrollerRef);
  const [heldScale, setHeldScale] = useState<number>();
  const [zoomedScale, setZoomedScale] = useState<number>();
  const fitScale = Math.min(SCALES.fitMax, width / duration);
  const scale =
    heldScale ??
    (isPhone
      ? (zoomedScale ?? SCALES.phone)
      : Math.max(zoomedScale ?? 0, fitScale));

  useZoomGestures(scrollerRef, {
    getScale: () => scale,
    setScale: (newScale, point) => {
      const scroller = scrollerRef.current!;
      const x = isPhone ? 0 : point.x - scroller.getBoundingClientRect().left;

      anchorRef.current = {
        time: isPhone ? app.getState().time : (scroller.scrollLeft + x) / scale,
        x,
      };
      setZoomedScale(
        Math.min(
          Math.max(newScale, isPhone ? SCALES.phoneMin : fitScale),
          SCALES.max,
        ),
      );
    },
  });

  useLayoutEffect(() => {
    if (anchorRef.current) {
      const { time, x } = anchorRef.current;

      scrollerRef.current!.scrollLeft = time * scale - x;
      anchorRef.current = undefined;
    }
  }, [scale]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current!;
    const showTime = () => {
      const { isPlaying, time } = app.getState();
      const x = time * scale;

      if (isPhone) {
        if (!isHeldRef.current && Math.abs(scroller.scrollLeft - x) > 0.5) {
          scroller.scrollLeft = x;
        }
        return;
      }
      if (headRef.current) {
        headRef.current.style.transform = `translateX(${x}px)`;
      }

      if (
        isPlaying &&
        (x < scroller.scrollLeft ||
          x > scroller.scrollLeft + scroller.clientWidth)
      ) {
        scroller.scrollLeft = x - scroller.clientWidth / 10;
      }
    };
    showTime();

    return app.subscribe(showTime);
  }, [app, heldScale, isPhone, scale, width]);

  // A finger that holds a clip moves it
  useEffect(() => {
    const scroller = scrollerRef.current!;
    const keepInPlace = (event: TouchEvent) => {
      if (app.getState().liftedId !== undefined && event.cancelable) {
        event.preventDefault();
      }
    };
    scroller.addEventListener('touchmove', keepInPlace, { passive: false });

    return () => scroller.removeEventListener('touchmove', keepInPlace);
  }, [app]);

  function hold(isHeld: boolean): void {
    isHeldRef.current = isHeld;
    setHeldScale(isHeld ? scale : undefined);
  }

  function scrub(downEvent: PointerEvent): void {
    const { left } = (
      downEvent.currentTarget as HTMLElement
    ).getBoundingClientRect();
    const goTo = ({ clientX }: PointerEvent) =>
      seek(app, (clientX - left) / scale);

    pause(app);
    goTo(downEvent);
    followPointer(downEvent, goTo);
  }

  return (
    <section
      aria-label="Timeline"
      className={cn(classes.timeline, { [classes.phone]: isPhone })}
    >
      <div
        className={classes.scroller}
        onPointerDown={({ target }) => {
          if (isPhone) {
            pause(app);
          } else if (!(target as HTMLElement).closest('button, i')) {
            select(app, undefined);
          }
        }}
        onScroll={({ currentTarget }) => {
          const { isPlaying, time } = app.getState();
          const { scrollLeft } = currentTarget;

          if (
            isPhone &&
            !isPlaying &&
            !isHeldRef.current &&
            Math.abs(scrollLeft - time * scale) > 1
          ) {
            seek(app, scrollLeft / scale);
          }
        }}
        onWheel={({ ctrlKey, currentTarget, deltaX, deltaY, metaKey }) => {
          if (!ctrlKey && !metaKey && Math.abs(deltaY) > Math.abs(deltaX)) {
            currentTarget.scrollLeft += deltaY;
          }
        }}
        ref={scrollerRef}
      >
        <div className={classes.track}>
          {width > 0 && (
            <div className={classes.lanes} style={{ width: duration * scale }}>
              <div
                aria-hidden="true"
                className={classes.ruler}
                onPointerDown={isPhone ? undefined : scrub}
              >
                {getTicks(duration, scale).map(({ isLong, time }) => (
                  <i
                    className={cn({ [classes.long]: isLong })}
                    key={time}
                    style={{ left: time * scale }}
                  >
                    {isLong && formatSeconds(time)}
                  </i>
                ))}
              </div>
              <TextLane onHold={hold} pixelsPerSecond={scale} />
              <ClipLane
                height={isPhone && !isCompact ? 108 : 76}
                onHold={hold}
                pixelsPerSecond={scale}
              />
              <MusicLane height={isPhone ? 44 : 36} pixelsPerSecond={scale} />
              {!isPhone && (
                <i className={classes.head} key="head" ref={headRef} />
              )}
            </div>
          )}
        </div>
      </div>
      {isPhone && (
        <i className={cn(classes.head, { [classes.hidden]: heldScale })} />
      )}
    </section>
  );
};
