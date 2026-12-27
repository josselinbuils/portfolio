import { type Position } from '@/platform/interfaces/Position';

import {
  type GameResult,
  type Player,
  type Referee,
} from '../../shared/interfaces';
import { type Rules } from '../interfaces';
import { getLines } from './getLines';
import { NestedBoard } from './NestedBoard';

export type Mark = '' | 'o' | 'x';

const MARKS = { computer: 'x', user: 'o' } as const;
const PLAYERS: Player[] = ['user', 'computer'];

export class Game implements Referee<Position<number>> {
  readonly grid: Mark[][];
  readonly history: Position<number>[] = [];
  /** Allowed moves. */
  moves: Position<number>[];
  result?: GameResult;
  turn: Player;
  winningCells: Position<number>[] = [];
  private readonly lines: number[][];
  private readonly nestedBoard?: NestedBoard;
  private readonly rules: Rules;

  constructor(rules: Rules, firstPlayer: Player) {
    const { inARow, nested, size } = rules;

    this.grid = Array.from({ length: size }, () => Array<Mark>(size).fill(''));
    this.lines = getLines(size, inARow);
    this.nestedBoard = nested ? new NestedBoard() : undefined;
    this.rules = rules;
    this.turn = firstPlayer;
    this.moves = this.getMoves();
  }

  /** @returns The mark of the winner of each small grid of a nested game. */
  getSmallGridWinners(): Mark[] {
    const { nestedBoard } = this;

    return nestedBoard === undefined
      ? []
      : Array.from({ length: 9 }, (_, grid) => {
          const winner = PLAYERS.find((_player, index) =>
            nestedBoard.isGridWon(grid, index),
          );
          return winner === undefined ? '' : MARKS[winner];
        });
  }

  play({ x, y }: Position<number>): void {
    if (!this.moves.some((move) => move.x === x && move.y === y)) {
      // Not at(), which accepts negative positions
      const mark = (this.grid[y] as Mark[] | undefined)?.[x];
      const position = `{ x: ${x}, y: ${y} }`;

      throw new Error(
        mark === ''
          ? `Position ${position} is not in the small grid to play in.`
          : mark === undefined
            ? `There is no cell in position ${position}.`
            : `There is already a mark in position ${position}.`,
      );
    }

    this.grid[y][x] = MARKS[this.turn];
    this.history.push({ x, y });
    this.nestedBoard?.play(
      NestedBoard.toMove({ x, y }),
      PLAYERS.indexOf(this.turn),
    );
    this.winningCells = this.getWinningCells();

    if (this.winningCells.length > 0) {
      this.moves = [];
      this.result = this.turn === 'user' ? 'won' : 'lost';
      return;
    }
    this.moves = this.getMoves();
    this.result = this.moves.length === 0 ? 'drawn' : undefined;
    this.turn = this.turn === 'user' ? 'computer' : 'user';
  }

  /** @returns The same game after its first moves only. */
  rewind(moveCount: number): Game {
    const firstMove = this.history.at(0);
    const isUserFirst =
      firstMove === undefined || this.grid[firstMove.y][firstMove.x] === 'o';
    const game = new Game(this.rules, isUserFirst ? 'user' : 'computer');

    this.history.slice(0, moveCount).forEach((move) => game.play(move));
    return game;
  }

  private getMoves(): Position<number>[] {
    return (
      this.nestedBoard
        ?.getMoves()
        .map((move) => NestedBoard.toPosition(move)) ??
      this.grid.flatMap((row, y) =>
        row.flatMap((mark, x) => (mark === '' ? [{ x, y }] : [])),
      )
    );
  }

  /** @returns The cells to highlight if the current player has just won. */
  private getWinningCells(): Position<number>[] {
    const { grid, lines, nestedBoard, turn } = this;
    const mark = MARKS[turn];
    const size = grid.length;

    const cells =
      nestedBoard
        ?.getWinningGrids(PLAYERS.indexOf(turn))
        .flatMap((smallGrid) =>
          Array.from({ length: 9 }, (_, cell) =>
            NestedBoard.toPosition(smallGrid * 9 + cell),
          ),
        ) ??
      lines
        .map((line) =>
          line.map((cell) => ({ x: cell % size, y: Math.floor(cell / size) })),
        )
        .find((line) => line.every(({ x, y }) => grid[y][x] === mark)) ??
      [];

    return cells.filter(({ x, y }) => grid[y][x] === mark);
  }
}
