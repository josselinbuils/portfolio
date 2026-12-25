import { type FunctionComponent } from 'preact';

import { type BoardProps } from '../../shared/interfaces';
import { type TicTacToeLevel } from '../levels';
import { type Game } from '../utils/Game';
import { Cross } from './Cross';
import { Grid } from './Grid';
import { getGridPath, VIEW_SIZE } from './helpers/layout';
import { Round } from './Round';

const SMALL_GRID_SIZE = VIEW_SIZE / 3;
const WON_GRID_COLORS = {
  o: 'rgb(41 185 173 / 25%)',
  x: 'rgb(195 195 195 / 15%)',
};

export const Board: FunctionComponent<BoardProps<Game, TicTacToeLevel>> = ({
  game,
  level: { nested, size },
}) => (
  <svg
    aria-label="Grid"
    fill="#29b9ad"
    role="img"
    stroke="#29b9ad"
    strokeWidth={2}
    viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
  >
    {game?.getSmallGridWinners().map(
      (winner, index) =>
        winner && (
          <rect
            fill={WON_GRID_COLORS[winner]}
            height={SMALL_GRID_SIZE}
            // Small grids never move
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            stroke="none"
            width={SMALL_GRID_SIZE}
            x={(index % 3) * SMALL_GRID_SIZE}
            y={Math.floor(index / 3) * SMALL_GRID_SIZE}
          />
        ),
    )}
    <Grid lastMove={game?.history.at(-1)} size={size}>
      {nested && (
        <path d={getGridPath([SMALL_GRID_SIZE, SMALL_GRID_SIZE * 2])} />
      )}
      {game?.history.map((position, index) => {
        const { x, y } = position;
        const Mark = game.grid[y][x] === 'o' ? Round : Cross;

        return (
          <Mark
            highlighted={game.winningCells.some(
              (cell) => cell.x === x && cell.y === y,
            )}
            // Moves are never reordered
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            position={position}
            size={size}
          />
        );
      })}
    </Grid>
  </svg>
);
