import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { LevelPath } from './LevelPath';
import classes from './MatchHeader.module.css';

export type MatchHeaderProps = {
  match: Match;
};

/** Levels, with the goal of the current one. */
export const MatchHeader: FunctionComponent<MatchHeaderProps> = ({ match }) => (
  <div className={classes.matchHeader}>
    <LevelPath className={classes.levels} isNamed match={match} />
    <div className={classes.goal}>{useStore(match).level.goal}</div>
  </div>
);
