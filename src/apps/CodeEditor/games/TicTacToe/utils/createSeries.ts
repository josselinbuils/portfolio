import { type Position } from '@/platform/interfaces/Position';

import { type TicTacToeLevel } from '../levels';
import { Game } from './Game';

/** Each player starts in turn, and each opening is played by both sides. */
export function createSeries(
  level: TicTacToeLevel,
  random = Math.random,
): (index: number) => Game {
  let opening: Position<number>[] = [];

  return (index) => {
    const isUserFirst = index % 2 === 0;
    const game = new Game(level, isUserFirst ? 'user' : 'computer');

    if (isUserFirst) {
      opening = drawOpening(level, random);
    }
    opening.forEach((move) => game.play(move));
    return game;
  };
}

/** @returns Random first moves, which make the games of a series different. */
function drawOpening(
  { openingLength, ...rules }: TicTacToeLevel,
  random: () => number,
): Position<number>[] {
  const center = rules.size / 2 - 1;
  const game = new Game(rules, 'user');

  for (let i = 0; i < openingLength; i++) {
    const moves = rules.nested
      ? game.moves
      : game.moves.filter(
          ({ x, y }) => Math.abs(x - center) < 2 && Math.abs(y - center) < 2,
        );
    game.play(moves[Math.floor(random() * moves.length)]);
  }
  return game.history;
}
