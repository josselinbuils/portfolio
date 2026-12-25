import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { LevelTabs } from './LevelTabs';
import classes from './MatchTabs.module.css';

export type MatchTabsProps = {
  match: Match;
};

/** Levels, with the goal of the selected one. */
export const MatchTabs: FunctionComponent<MatchTabsProps> = ({ match }) => {
  const { goal, name } = useStore(match).level;

  return (
    <div className={classes.matchTabs}>
      <LevelTabs className={classes.levels} match={match} />
      <div className={classes.goal}>
        {name}: {goal}
      </div>
    </div>
  );
};
