import { faPlay } from '@fortawesome/free-solid-svg-icons/faPlay';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type Match } from '../utils/createMatch';
import { formatTime } from '../utils/formatTime';
import { getShownGame } from '../utils/getShownGame';
import { getScore, getSlowestTime } from '../utils/playSeries';
import { GameSquares } from './GameSquares';
import squareClasses from './GameSquares.module.css';
import classes from './MatchSummary.module.css';

export type MatchSummaryProps = {
  match: Match;
  onRun: () => void;
};

type NextStep = { label: string; onClick: () => void };

/** The level, then the result of its games, and what to do next. */
export const MatchSummary: FunctionComponent<MatchSummaryProps> = ({
  match,
  onRun,
}) => {
  const state = useStore(match);
  const { areRulesDisplayed, games, isRunning, level } = state;
  const { canBeDrawn, getRules, levels } = match.definition;
  const { gameIndex } = getShownGame(state);
  const isPlayed = isRunning || games.length > 0;
  const isEnded = games.at(level.gameCount - 1)?.game.result !== undefined;
  const score = getScore(games);
  const gap = level.getGap(score);
  const isBeaten = isEnded && gap === undefined;
  const nextLevel = levels.find(({ id }) => id === level.id + 1);

  const lostIndexes = games.flatMap(({ game }, index) =>
    game.result === 'lost' ? [index] : [],
  );
  const nextLostIndex =
    lostIndexes.find((index) => index > gameIndex) ?? lostIndexes.at(0);

  function getTitle(): string {
    if (isRunning) {
      return `Game ${Math.max(1, games.length)} of ${level.gameCount}`;
    }
    return isEnded
      ? `Level ${level.id} ${isBeaten ? '' : 'not '}beaten`
      : `Stopped at game ${games.length}`;
  }

  function getNextStep(): NextStep | undefined {
    if (areRulesDisplayed || !isEnded) {
      return undefined;
    }
    if (isBeaten) {
      return (
        nextLevel && {
          label: `Next: ${nextLevel.name.toLowerCase()}`,
          onClick: () => match.selectLevel(nextLevel.id),
        }
      );
    }
    return nextLostIndex === undefined
      ? undefined
      : {
          label: 'Show a lost game',
          onClick: () => match.showGame(nextLostIndex),
        };
  }

  const nextStep = getNextStep();

  return (
    <div className={classes.matchSummary}>
      {areRulesDisplayed ? (
        <>
          <div className={classes.title}>Rules</div>
          {getRules(level).map((rule) => (
            <div key={rule}>{rule}</div>
          ))}
        </>
      ) : (
        <>
          {isPlayed ? (
            <div className={classes.heading}>
              <div
                className={cn(classes.title, { [classes.beaten]: isBeaten })}
              >
                {getTitle()}
              </div>
              <div className={classes.score}>
                {(['won', 'drawn', 'lost'] as const)
                  .filter((result) => result !== 'drawn' || canBeDrawn)
                  .map((result) => (
                    <span key={result}>
                      <span
                        className={cn(classes.key, squareClasses[result])}
                      />
                      {score[result]} {result}
                    </span>
                  ))}
              </div>
            </div>
          ) : (
            <>
              <div className={classes.title}>
                Level {level.id}, {level.name.toLowerCase()}
              </div>
              <div>{level.about}</div>
              <div className={classes.goal}>To beat it: {level.goal}.</div>
            </>
          )}
          <GameSquares match={match} />
          {isPlayed && (
            <div>
              {isEnded && gap && `${gap}. `}
              Slowest move {formatTime(getSlowestTime(games))}.
            </div>
          )}
        </>
      )}
      {!isRunning && (
        <div className={classes.actions}>
          {nextStep && (
            <button
              className={classes.main}
              onClick={nextStep.onClick}
              type="button"
            >
              {nextStep.label}
            </button>
          )}
          <button
            className={cn({ [classes.main]: !nextStep })}
            onClick={onRun}
            type="button"
          >
            {isPlayed ? (
              'Run again'
            ) : (
              <>
                <FontAwesomeIcon icon={faPlay} /> Run your code
              </>
            )}
          </button>
          <button onClick={match.toggleRules} type="button">
            {areRulesDisplayed ? 'Back' : 'Rules'}
          </button>
        </div>
      )}
    </div>
  );
};
