import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
import { faRobot } from '@fortawesome/free-solid-svg-icons/faRobot';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { Tab } from '../../../components/Tab/Tab';
import { Tabs } from '../../../components/Tabs/Tabs';
import { type Match } from '../utils/createMatch';
import classes from './LevelTabs.module.css';

export type LevelTabsProps = {
  className?: string;
  /** Displays the numbers of the levels only, over the full width. */
  isCompact?: boolean;
  match: Match;
};

export const LevelTabs: FunctionComponent<LevelTabsProps> = ({
  className,
  isCompact = false,
  match,
}) => {
  const { beatenLevelIds, level } = useStore(match);

  return (
    <Tabs className={cn(classes.levelTabs, className)}>
      {match.definition.levels.map(({ about, id, name }) => (
        <Tab
          aria-label={`Level ${id}, ${name.toLowerCase()}`}
          className={cn({
            [classes.beaten]: beatenLevelIds.includes(id),
            [classes.compact]: isCompact,
          })}
          icon={beatenLevelIds.includes(id) ? faCheck : faRobot}
          key={id}
          onClick={() => match.selectLevel(id)}
          selected={id === level.id}
          title={`${name}. ${about}`}
        >
          {isCompact ? id : `Level ${id}`}
        </Tab>
      ))}
    </Tabs>
  );
};
