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
  levels: LEVELS,
  moveIntervalMs: 320,
  rewind: (game, shotCount) => game.rewind(shotCount),
  storageKey: 'battleship',
});
