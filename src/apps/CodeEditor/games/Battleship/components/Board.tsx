import { type FunctionComponent } from 'preact';

import { BoardImage } from '../../shared/components/BoardImage';
import { type BoardProps, type Level } from '../../shared/interfaces';
import { type Game } from '../utils/Game';
import { BOARD_HEIGHT, BOARD_WIDTH, SHOTS_X } from './helpers/layout';
import { SeaGrid } from './SeaGrid';

export const Board: FunctionComponent<BoardProps<Game, Level>> = ({ game }) => {
  const lastShot = game?.history.at(-1);

  return (
    <BoardImage
      height={BOARD_HEIGHT}
      label="Your fleet and your shots"
      width={BOARD_WIDTH}
    >
      <SeaGrid
        isFleetVisible
        label="Your fleet"
        lastShot={lastShot?.player === 'computer' ? lastShot : undefined}
        sea={game?.seas.user}
        x={0}
      />
      <SeaGrid
        isFleetVisible={game?.result !== undefined}
        label="Your shots"
        lastShot={lastShot?.player === 'user' ? lastShot : undefined}
        sea={game?.seas.computer}
        x={SHOTS_X}
      />
    </BoardImage>
  );
};
