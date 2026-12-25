import { type Position } from '@/platform/interfaces/Position';

import { type Level } from '../shared/interfaces';
import { createWorkerPlayer } from '../shared/utils/createWorkerPlayer';
import { defineGame } from '../shared/utils/defineGame';
import { Board } from './components/Board';
import { BOARD_HEIGHT, BOARD_WIDTH } from './components/helpers/layout';
import { FLEET_SIZES } from './constants';
import { type Move, type Ship } from './interfaces';
import { LEVELS } from './levels';
import { type ComputerMoveRequest } from './utils/computer/getComputerMove';
import { createSeries } from './utils/createSeries';
import { type Game } from './utils/Game';

export const battleship = defineGame<Move, Game, Level>({
  api: {
    answers: { onMyTurn: 'shoot', onNewGame: 'placeMyFleet' },
    name: 'battleship',
  },
  askUser: async ({ history, seas: { computer, user } }, _, ask) => {
    // The sea checks both answers
    if (user === undefined) {
      const [fleet] = await ask('onNewGame', FLEET_SIZES);
      return fleet as Ship[];
    }
    const [x, y] = await ask('onMyTurn', computer?.marks, {
      computerShots: history
        .filter(({ player }) => player === 'computer')
        .map((shot) => ({ x: shot.x, y: shot.y })),
      sizes: computer?.getSizesAfloat(),
    });
    return { x, y } as Position<number>;
  },
  Board,
  boardRatio: BOARD_WIDTH / BOARD_HEIGHT,
  canBeDrawn: false,
  createComputer: ({ id }) =>
    createWorkerPlayer(
      new Worker(
        new URL('./utils/computer/computerWorker.ts', import.meta.url),
        { type: 'module' },
      ),
      ({ memory, seas: { computer, user } }: Game) =>
        ({
          isPlacing: computer === undefined,
          levelId: id,
          marks: user?.marks.flat() ?? [],
          memory,
          sizes: user?.getSizesAfloat() ?? [],
        }) satisfies ComputerMoveRequest,
    ),
  createSeries,
  describeMove: ({ history }, index) => {
    const { mark, player, x, y } = history[index];

    return [
      player === 'user' ? 'you' : 'AI ',
      `${x}, ${y}${mark === 'miss' ? '' : ` ${mark}`}`,
    ];
  },
  getRules: ({ gameCount }) => [
    `Each run plays ${gameCount} games, where each player starts in turn. Your variables are kept from one game to the next.`,
    'onNewGame gives you the sizes of your 5 ships. Answer with placeMyFleet(ships), a ship being { x, y, size, vertical }. It goes right from its cell, or down if it is vertical. Ships can touch, not overlap.',
    `onMyTurn gives you your shots: grid[y][x] is '', 'miss', 'hit' or 'sunk'. Answer with shoot(x, y).`,
    'sizes has the ships left to sink, computerShots the cells where the computer shot in this game.',
    'timeLeft() is what is left of your second, in milliseconds.',
    'An illegal fleet or shot, or a late answer, stops the run.',
  ],
  levels: LEVELS,
  moveIntervalMs: 320,
  rewind: (game, shotCount) => game.rewind(shotCount),
  storageKey: 'battleship',
});
