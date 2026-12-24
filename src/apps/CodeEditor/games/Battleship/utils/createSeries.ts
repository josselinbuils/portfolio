import { SEA_SIZE } from '../constants';
import { type Memory } from '../interfaces';
import { Game } from './Game';

/** Each player starts in turn, the computer remembering every game. */
export function createSeries(): (index: number) => Game {
  const createCells = () => Array<number>(SEA_SIZE ** 2).fill(0);
  const memory: Memory = {
    earliness: createCells(),
    gameCount: 0,
    hits: createCells(),
    shots: createCells(),
  };
  let game: Game | undefined;

  return (index) => {
    if (game) {
      remember(memory, game);
    }
    game = new Game(index % 2 === 0 ? 'user' : 'computer', memory);
    return game;
  };
}

function remember(memory: Memory, { history }: Game): void {
  memory.gameCount++;

  history.forEach(({ mark, player, x, y }, index) => {
    const cell = y * SEA_SIZE + x;

    if (player === 'user') {
      // Each player shoots every other turn
      memory.earliness[cell] += 1 - index / 2 / SEA_SIZE ** 2;
    } else {
      memory.shots[cell]++;
      memory.hits[cell] += mark === 'miss' ? 0 : 1;
    }
  });
}
