import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { formatTime } from '../utils/formatTime';
import { getShownGame } from '../utils/getShownGame';
import classes from './MoveList.module.css';

export type MoveListProps = {
  className?: string;
  match: Match;
};

/** Moves numbered as the lines of the editor, the shown one kept visible. */
export const MoveList: FunctionComponent<MoveListProps> = ({
  className,
  match,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const { moveCount, played } = getShownGame(useStore(match));
  const times = played?.times ?? [];
  const activeIndex = moveCount - 1;

  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.children[activeIndex] as HTMLElement | undefined;

    if (!list || !row) {
      return;
    }
    const bottom = row.offsetTop + row.offsetHeight - list.clientHeight;
    list.scrollTop = Math.min(Math.max(list.scrollTop, bottom), row.offsetTop);
  }, [activeIndex, times.length]);

  return (
    <div
      aria-label="Moves"
      className={cn(classes.moveList, className)}
      ref={listRef}
      role="group"
    >
      {played &&
        times.map((time, index) => {
          const [mark, text] = match.definition.describeMove(
            played.game,
            index,
          );
          return (
            <button
              aria-current={index === activeIndex}
              className={cn(classes.move, {
                [classes.active]: index === activeIndex,
              })}
              // Moves are never reordered
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              onClick={() => match.selectMove(index + 1)}
              type="button"
            >
              <span className={classes.number}>{index + 1}</span>
              <span className={classes.content}>
                <span>
                  <span className={classes.mark}>{mark}</span> {text}
                </span>
                <span className={classes.time}>
                  {time === undefined ? 'opening' : formatTime(time)}
                </span>
              </span>
            </button>
          );
        })}
    </div>
  );
};
