import { type FunctionComponent } from 'preact';

import { type BoardProps, type Level } from '../../shared/interfaces';
import { type Game } from '../utils/Game';
import { BOARD_HEIGHT, BOARD_WIDTH, RADAR_X } from './helpers/layout';
import { SeaGrid } from './SeaGrid/SeaGrid';

/** The fleet of the user at sea, and the one of the computer on a radar. */
export const Board: FunctionComponent<BoardProps<Game, Level>> = ({ game }) => {
  const lastShot = game?.history.at(-1);

  return (
    <svg
      aria-label="Your fleet and your shots"
      role="img"
      viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
    >
      <SeaGrid
        isFleetVisible
        label="Your fleet"
        lastShot={lastShot?.player === 'computer' ? lastShot : undefined}
        sea={game?.seas.user}
      />
      <g transform={`translate(${RADAR_X} 0)`}>
        <SeaGrid
          isFleetVisible={game?.result !== undefined}
          isRadar
          label="Your shots"
          lastShot={lastShot?.player === 'user' ? lastShot : undefined}
          sea={game?.seas.computer}
        />
      </g>
    </svg>
  );
};
