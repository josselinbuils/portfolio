import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { getScoreText } from '../utils/getScoreText';
import { getShownGame } from '../utils/getShownGame';
import { LevelTabs } from './LevelTabs';
import classes from './MatchTabs.module.css';

export type MatchTabsProps = {
  match: Match;
};

/** Levels and score, displayed as tabs above the console. */
export const MatchTabs: FunctionComponent<MatchTabsProps> = ({ match }) => {
  const state = useStore(match);
  const { gameIndex, isLive, played } = getShownGame(state);
  const { gameCount, goal, name } = state.level;
  const gameNumber = gameIndex + 1;

  return (
    <div className={classes.header}>
      <LevelTabs className={classes.levels} match={match} />
      <div className={classes.status}>
        <span className={classes.name}>{name}: </span>
        {played === undefined
          ? goal
          : `${getScoreText(state.games)}, ${
              isLive
                ? `game ${gameNumber} of ${gameCount}`
                : `game ${gameNumber} ${played.game.result === undefined && !state.isRunning ? 'stopped' : 'shown'}`
            }`}
      </div>
    </div>
  );
};
