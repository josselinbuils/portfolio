import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { getShownGame } from '../utils/getShownGame';

export type ShownBoardProps = {
  className?: string;
  match: Match;
};

export const ShownBoard: FunctionComponent<ShownBoardProps> = ({
  className,
  match,
}) => {
  const state = useStore(match);
  const { moveCount, played } = getShownGame(state);
  const { Board, boardRatio, rewind } = match.definition;

  return (
    <div className={className} style={{ aspectRatio: boardRatio }}>
      <Board
        game={
          played && moveCount < played.times.length
            ? rewind(played.game, moveCount)
            : played?.game
        }
        level={state.level}
      />
    </div>
  );
};
