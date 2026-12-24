import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { formatTime } from '../utils/formatTime';
import { getShownGame } from '../utils/getShownGame';
import classes from './GameList.module.css';
import { NumberedRows } from './NumberedRows';

export type GameListProps = {
  className?: string;
  match: Match;
};

export const GameList: FunctionComponent<GameListProps> = ({
  className,
  match,
}) => {
  const state = useStore(match);
  const { games, isRunning } = state;

  return (
    <NumberedRows
      activeIndex={getShownGame(state).gameIndex}
      className={className}
      label="Games"
      onSelect={(index) => match.replay(index)}
      rows={games.map(({ game, slowestTime, times }) => {
        const status = game.result ?? (isRunning ? 'playing' : 'stopped');

        return (
          <>
            <span>
              <span className={classes[status]}>{status}</span>
              {game.result
                ? ` in ${times.length} moves`
                : !isRunning && ` at move ${times.length + 1}`}
            </span>
            {game.result && <span>{formatTime(slowestTime)}</span>}
          </>
        );
      })}
    />
  );
};
