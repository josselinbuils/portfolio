import { type FunctionComponent } from 'preact';
import { useStore } from 'zustand/react';

import { type Match } from '../utils/createMatch';
import { formatTime } from '../utils/formatTime';
import { getShownGame } from '../utils/getShownGame';
import classes from './MoveList.module.css';
import { NumberedRows } from './NumberedRows';

export type MoveListProps = {
  match: Match;
};

export const MoveList: FunctionComponent<MoveListProps> = ({ match }) => {
  const { moveCount, played } = getShownGame(useStore(match));

  return (
    <NumberedRows
      activeIndex={moveCount - 1}
      className={classes.moveList}
      label="Moves"
      onSelect={(index) => match.selectMove(index + 1)}
      rows={played?.times.map((time, index) => {
        const [mark, text] = match.definition.describeMove(played.game, index);

        return (
          <>
            <span>
              <span className={classes.mark}>{mark}</span> {text}
            </span>
            <span>{time === undefined ? 'opening' : formatTime(time)}</span>
          </>
        );
      })}
    />
  );
};
