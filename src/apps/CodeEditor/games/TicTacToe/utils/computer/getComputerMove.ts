import { type Position } from '@/platform/interfaces/Position';

import { type Rules } from '../../interfaces';
import { findLineMove } from './helpers/findLineMove';
import { findNestedMove } from './helpers/findNestedMove';
import { findBlockingMove, findPerfectMove } from './helpers/findSmallGridMove';

export type ComputerMoveRequest = {
  history: Position<number>[];
  levelId: number;
  rules: Rules;
};

/** @returns The move of the computer after the moves of both players. */
export function getComputerMove(
  { history, levelId, rules }: ComputerMoveRequest,
  random: () => number,
): Position<number> {
  switch (levelId) {
    case 1:
      return findBlockingMove(history, random);
    case 2:
      return findPerfectMove(history, random);
    case 3:
      return findLineMove(rules, history, {
        depth: 2,
        noise: 20,
        random,
        width: 12,
      });
    case 4:
      return findLineMove(rules, history, {
        depth: 3,
        noise: 6,
        random,
        width: 10,
      });
    case 5:
      return findNestedMove(history, {
        playouts: 3000,
        random,
        winsGrids: false,
      });
    default:
      return findNestedMove(history, {
        playouts: 40_000,
        random,
        winsGrids: true,
      });
  }
}
