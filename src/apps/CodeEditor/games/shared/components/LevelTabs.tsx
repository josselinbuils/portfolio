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
  match: Match;
};

export const LevelTabs: FunctionComponent<LevelTabsProps> = ({
  className,
  match,
}) => {
  const { beatenLevelIds, level } = useStore(match);

  return (
    <Tabs className={cn(classes.levelTabs, className)}>
      {match.definition.levels.map(({ about, id, name }) => (
        <Tab
          aria-label={`Level ${id}, ${name.toLowerCase()}`}
          className={cn(classes.level, {
            [classes.beaten]: beatenLevelIds.includes(id),
          })}
          icon={beatenLevelIds.includes(id) ? faCheck : faRobot}
          key={id}
          onClick={() => match.selectLevel(id)}
          selected={id === level.id}
          title={`${name}. ${about}`}
        >
          {id}
        </Tab>
      ))}
    </Tabs>
  );
};
