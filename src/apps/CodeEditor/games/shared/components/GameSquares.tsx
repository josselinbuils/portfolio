import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type PlayedGame } from '../interfaces';
import { type Match } from '../utils/createMatch';
import { getShownGame } from '../utils/getShownGame';
import classes from './GameSquares.module.css';

export type GameSquaresProps = {
  match: Match;
};

/** One square by game of the level, each one showing its game. */
export const GameSquares: FunctionComponent<GameSquaresProps> = ({ match }) => {
  const state = useStore(match);
  const { games, isRunning, level } = state;
  const { gameIndex, played: shownGame } = getShownGame(state);

  function describe(index: number, played: PlayedGame | undefined): string {
    const { result } = played?.game ?? {};
    const moveCount = played?.times.length ?? 0;
    let status = 'not played';

    if (result) {
      status = `${result} in ${moveCount} moves`;
    } else if (played) {
      status = isRunning ? 'playing' : `stopped at move ${moveCount + 1}`;
    }
    return `Game ${index + 1}, ${status}`;
  }

  return (
    <>
      <div aria-label="Games" className={classes.squares} role="group">
        {Array.from({ length: level.gameCount }, (_, index) => {
          const played = games.at(index);
          const label = describe(index, played);

          return (
            <button
              aria-current={played !== undefined && index === gameIndex}
              aria-label={label}
              className={cn(
                classes.square,
                played?.game.result && classes[played.game.result],
              )}
              disabled={played === undefined}
              key={index}
              onClick={() => match.showGame(index)}
              title={label}
              type="button"
            />
          );
        })}
      </div>
      {shownGame && <div>{describe(gameIndex, shownGame)}</div>}
    </>
  );
};
