import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type Match } from '../utils/createMatch';
import classes from './LevelPath.module.css';

export type LevelPathProps = {
  className?: string;
  /** Whether the current step has the name of its level. */
  isNamed?: boolean;
  match: Match;
};

/** One step by level, the line being coloured after the beaten ones. */
export const LevelPath: FunctionComponent<LevelPathProps> = ({
  className,
  isNamed = false,
  match,
}) => {
  const { beatenLevelIds, level } = useStore(match);

  return (
    <ol aria-label="Levels" className={cn(classes.levelPath, className)}>
      {match.definition.levels.map(({ about, id, name }) => {
        const isBeaten = beatenLevelIds.includes(id);
        const isCurrent = id === level.id;

        return (
          <li className={cn({ [classes.beaten]: isBeaten })} key={id}>
            <button
              aria-current={isCurrent ? 'step' : undefined}
              aria-label={`Level ${id}, ${name.toLowerCase()}${isBeaten ? ', beaten' : ''}`}
              onClick={() => match.selectLevel(id)}
              title={`${name}. ${about}`}
              type="button"
            >
              {isBeaten ? <FontAwesomeIcon icon={faCheck} /> : id}
              {isNamed && isCurrent && <span>{name}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
};
