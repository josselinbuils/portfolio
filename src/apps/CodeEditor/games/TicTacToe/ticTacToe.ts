import { type Position } from '@/platform/interfaces/Position';

import { createWorkerPlayer } from '../shared/utils/createWorkerPlayer';
import { defineGame } from '../shared/utils/defineGame';
import { Board } from './components/Board';
import { LEVELS, type TicTacToeLevel } from './levels';
import { type ComputerMoveRequest } from './utils/computer/getComputerMove';
import { createSeries } from './utils/createSeries';
import { type Game } from './utils/Game';

export const ticTacToe = defineGame<Position<number>, Game, TicTacToeLevel>({
  api: { answers: { onMyTurn: 'placeMyMark' }, name: 'ticTacToe' },
  askUser: async ({ grid, moves }, { inARow }, ask) => {
    const [x, y] = await ask('onMyTurn', grid, { inARow, moves });
    // The referee checks the position
    return { x, y } as Position<number>;
  },
  Board,
  boardRatio: 1,
  canBeDrawn: true,
  createComputer: ({ id, inARow, nested, size }) =>
    createWorkerPlayer(
      new Worker(
        new URL('./utils/computer/computerWorker.ts', import.meta.url),
        {
          type: 'module',
        },
      ),
      ({ history }: Game): ComputerMoveRequest => ({
        history,
        levelId: id,
        rules: { inARow, nested, size },
      }),
    ),
  createSeries,
  describeMove: ({ grid, history }, index) => {
    const { x, y } = history[index];
    return [grid[y][x], `${x}, ${y}`];
  },
  getRules: ({ gameCount, inARow, nested }) => [
    `Each run plays ${gameCount} games. Your mark is 'o', the computer has 'x'.`,
    ...(nested
      ? [
          'Nine small grids make the grid. A cell played in a small grid chooses the small grid of the next move, unless it is won or full: any other one can then be played. Win three small grids in a row.',
        ]
      : []),
    `onMyTurn gives you the grid: grid[y][x] is 'x', 'o' or '' when empty. Answer with placeMyMark(x, y).`,
    `moves has the cells you can play, inARow the number of marks to align: ${inARow} here.`,
    'timeLeft() is what is left of your second, in milliseconds.',
    'An illegal move, or a late one, stops the run.',
  ],
  levels: LEVELS,
  moveIntervalMs: 1000,
  rewind: (game, moveCount) => game.rewind(moveCount),
  storageKey: 'tic-tac-toe',
});
