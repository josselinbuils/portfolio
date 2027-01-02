import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faChevronUp } from '@fortawesome/free-solid-svg-icons/faChevronUp';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useEventListener } from '@/platform/hooks/useEventListener';

import classes from './TaskList.module.css';

/** Part of the height of the list that an arrow scrolls. */
const ARROW_STEP = 0.75;

/** Scrolls when the tasks do not all fit, with an arrow on each side where some are hidden. */
export const TaskList: FunctionComponent = ({ children }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [hasNext, setHasNext] = useState(false);

  function update(): void {
    const { clientHeight, scrollHeight, scrollTop } = listRef.current!;
    // The zoom of the browser gives parts of pixels
    setHasPrevious(scrollTop > 1);
    setHasNext(scrollHeight - clientHeight - scrollTop > 1);
  }

  const scroll = (direction: -1 | 1) => {
    const list = listRef.current!;
    list.scrollBy({ top: direction * ARROW_STEP * list.clientHeight });
  };

  useLayoutEffect(update);
  useEventListener('resize', update);

  return (
    <div className={classes.area}>
      <div
        className={cn(classes.list, {
          [classes.hasNext]: hasNext,
          [classes.hasPrevious]: hasPrevious,
        })}
        onScroll={update}
        ref={listRef}
      >
        {children}
      </div>
      <button
        aria-label="Previous apps"
        className={cn(classes.arrow, classes.previous)}
        disabled={!hasPrevious}
        onClick={() => scroll(-1)}
        tabIndex={-1}
        type="button"
      >
        <FontAwesomeIcon icon={faChevronUp} />
      </button>
      <button
        aria-label="Next apps"
        className={cn(classes.arrow, classes.next)}
        disabled={!hasNext}
        onClick={() => scroll(1)}
        tabIndex={-1}
        type="button"
      >
        <FontAwesomeIcon icon={faChevronDown} />
      </button>
    </div>
  );
};
