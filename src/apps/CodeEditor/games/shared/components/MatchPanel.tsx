import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { getScoreText } from '../utils/getScoreText';
import { GameList } from './GameList';
import { LevelTabs } from './LevelTabs';
import classes from './MatchPanel.module.css';
import { MoveTimes } from './MoveTimes';
import { ShownBoard } from './ShownBoard';

export type MatchPanelProps = {
  className?: string;
  match: Match;
};

/** Everything about the match, displayed beside the code. */
export const MatchPanel: FunctionComponent<MatchPanelProps> = ({
  className,
  match,
}) => {
  const {
    games,
    level: { about, name },
  } = useStore(match);

  return (
    <div className={cn(classes.matchPanel, className)}>
      <LevelTabs isCompact match={match} />
      <div className={classes.about}>
        <div className={classes.title}>
          <span>{name}</span>
          <span>{getScoreText(games)}</span>
        </div>
        {about}
      </div>
      <ShownBoard className={classes.board} match={match} />
      <div className={classes.separator} />
      <MoveTimes match={match} />
      <div className={classes.separator} />
      <GameList className={classes.games} match={match} />
    </div>
  );
};
