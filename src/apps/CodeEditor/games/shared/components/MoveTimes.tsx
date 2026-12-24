import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { formatTime } from '../utils/formatTime';
import { getShownGame } from '../utils/getShownGame';
import classes from './MoveTimes.module.css';

/** Time of a full bar, unless a move took longer. */
const MIN_SCALE_MS = 60;

export type MoveTimesProps = {
  match: Match;
};

export const MoveTimes: FunctionComponent<MoveTimesProps> = ({ match }) => {
  const { isLive, moveCount, played } = getShownGame(useStore(match));
  const times = (played?.times ?? []).map((time = 0) => time);
  const scale = Math.max(MIN_SCALE_MS, ...times);

  return (
    <div className={classes.moveTimes}>
      <div aria-label="Thinking time" className={classes.bars} role="group">
        {times.map((time, index) => (
          <button
            aria-label={`Move ${index + 1}, ${formatTime(time)}`}
            className={cn(classes.move, {
              [classes.active]: index === moveCount - 1,
              [classes.next]: index >= moveCount,
            })}
            // Moves are never reordered
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            onClick={() => match.selectMove(index + 1)}
            type="button"
          >
            <span
              className={classes.bar}
              style={{ height: `${(100 * time) / scale}%` }}
            />
          </button>
        ))}
      </div>
      <div className={classes.text}>
        {moveCount === 0 ? (
          'No move played'
        ) : (
          <>
            <span>
              Move {moveCount}
              {!isLive && ` of ${times.length}`}
            </span>
            <span>{formatTime(times[moveCount - 1])}</span>
          </>
        )}
      </div>
    </div>
  );
};
