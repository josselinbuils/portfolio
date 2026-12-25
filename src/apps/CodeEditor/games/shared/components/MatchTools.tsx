import { faForward } from '@fortawesome/free-solid-svg-icons/faForward';
import { faForwardStep } from '@fortawesome/free-solid-svg-icons/faForwardStep';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { ToolButton } from '../../../components/ToolButton/ToolButton';
import { type Match } from '../utils/createMatch';
import { getShownGame } from '../utils/getShownGame';

export type MatchToolsProps = {
  match: Match;
};

/** Buttons of the console for the file of a game. */
export const MatchTools: FunctionComponent<MatchToolsProps> = ({ match }) => {
  const state = useStore(match);
  const { isLive, played } = getShownGame(state);
  const { levels } = match.definition;
  const nextLevel = levels.find(({ id }) => id === state.level.id + 1);

  return (
    <>
      <ToolButton
        aria-pressed={state.isFullSpeed}
        icon={faForward}
        onClick={match.toggleFullSpeed}
        title="Full speed"
      />
      <ToolButton
        disabled={isLive || !played?.times.length}
        icon={faRotateLeft}
        onClick={() => match.replay()}
        title="Replay"
      />
      <ToolButton
        disabled={!nextLevel || !state.beatenLevelIds.includes(state.level.id)}
        icon={faForwardStep}
        onClick={() => nextLevel && match.selectLevel(nextLevel.id)}
        title="Next level"
      />
    </>
  );
};
