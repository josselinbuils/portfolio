import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { LevelPath } from './LevelPath';
import classes from './MatchPanel.module.css';
import { MatchSummary } from './MatchSummary';
import { MoveList } from './MoveList';
import { ShownBoard } from './ShownBoard';

export type MatchPanelProps = {
  className?: string;
  match: Match;
  onRun: () => void;
};

/** Everything about the match, displayed beside the code. */
export const MatchPanel: FunctionComponent<MatchPanelProps> = ({
  className,
  match,
  onRun,
}) => {
  const { goal, name } = useStore(match).level;

  return (
    <div className={cn(classes.matchPanel, className)}>
      <LevelPath match={match} />
      <div className={classes.goal}>
        {name}: {goal}
      </div>
      <ShownBoard className={classes.board} match={match} />
      <div className={classes.separator} />
      <MatchSummary match={match} onRun={onRun} />
      <div className={classes.separator} />
      <MoveList className={classes.moves} match={match} />
    </div>
  );
};
