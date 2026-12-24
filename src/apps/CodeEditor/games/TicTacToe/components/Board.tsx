import { type FunctionComponent } from 'preact';

import { type BoardProps } from '../../shared/interfaces';
import { type TicTacToeLevel } from '../levels';
import { type Game } from '../utils/Game';
import { Cross } from './Cross';
import { Grid } from './Grid';
import { Round } from './Round';

export const Board: FunctionComponent<BoardProps<Game, TicTacToeLevel>> = ({
  game,
  level,
}) => (
  <Grid
    lastMove={game?.history.at(-1)}
    rules={level}
    smallGridWinners={game?.getSmallGridWinners() ?? []}
  >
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
          size={level.size}
        />
      );
    })}
  </Grid>
);
