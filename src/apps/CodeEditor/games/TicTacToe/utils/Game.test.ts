import { describe, expect, it } from 'vitest';

import { type Position } from '@/platform/interfaces/Position';

import { LEVELS } from '../levels';
import { Game } from './Game';

describe('Game', () => {
  const [level1, , level3, , level5] = LEVELS;

  function playAll(game: Game, moves: [x: number, y: number][]): Game {
    moves.forEach(([x, y]) => game.play({ x, y }));
    return game;
  }

  it('is won by completing a line', () => {
    const game = playAll(new Game(level1, 'computer'), [
      [2, 0],
      [0, 0],
      [1, 1],
      [0, 1],
      [0, 2],
    ]);

    expect(game.result).toBe('lost');
    expect(game.moves).toEqual([]);
    expect(game.winningCells).toEqual([
      { x: 2, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 2 },
    ]);
  });

  it('is drawn when the grid is full', () => {
    const game = playAll(new Game(level1, 'user'), [
      [0, 0],
      [1, 1],
      [2, 2],
      [1, 0],
      [1, 2],
      [0, 2],
      [2, 0],
      [2, 1],
      [0, 1],
    ]);

    expect(game.result).toBe('drawn');
    expect(game.winningCells).toEqual([]);
  });

  it('needs as many marks as the level asks for', () => {
    const game = new Game(level3, 'user');

    for (const x of [0, 1, 2]) {
      playAll(game, [
        [x, 0],
        [x, 5],
      ]);
      expect(game.result).toBeUndefined();
    }
    expect(playAll(game, [[3, 0]]).result).toBe('won');
  });

  it('refuses illegal moves', () => {
    const game = playAll(new Game(level1, 'user'), [[1, 1]]);

    expect(() => game.play({ x: 1, y: 1 })).toThrow('already a mark');
    expect(() => game.play({ x: 0, y: 3 })).toThrow('no cell');
    expect(() => game.play({ x: 3, y: 0 })).toThrow('no cell');
    expect(() => game.play({ x: -1, y: -1 })).toThrow('no cell');
    expect(() =>
      game.play({ x: '0', y: 0 } as unknown as Position<number>),
    ).toThrow('Position { x: 0, y: 0 }');
    expect(game.history).toEqual([{ x: 1, y: 1 }]);
  });

  it('is rewound without being changed', () => {
    const game = playAll(new Game(level1, 'computer'), [
      [1, 1],
      [0, 0],
      [2, 2],
    ]);
    const { grid, history, turn } = game.rewind(1);

    expect(grid.flat().join('')).toBe('x');
    expect(history).toEqual([{ x: 1, y: 1 }]);
    expect(turn).toBe('user');
    expect(game.history).toHaveLength(3);
  });

  describe('with nested grids', () => {
    /** The computer wins the top left grid, then the user is sent there. */
    const wonGrid: [number, number][] = [
      [0, 0],
      [1, 1],
      [3, 3],
      [0, 1],
      [0, 3],
      [2, 1],
    ];

    it('sends the next player to the grid of the cell played', () => {
      const game = playAll(new Game(level5, 'user'), [[5, 0]]);

      expect(game.moves).toHaveLength(9);
      expect(game.moves).toContainEqual({ x: 8, y: 2 });
      expect(() => game.play({ x: 0, y: 0 })).toThrow('small grid to play in');
    });

    it('lets the next player go anywhere if this grid is closed', () => {
      const game = playAll(new Game(level5, 'user'), wonGrid);

      expect(game.getSmallGridWinners()[0]).toBe('x');
      expect(game.result).toBeUndefined();

      playAll(game, [[6, 3]]);
      expect(game.moves.every(({ x, y }) => x > 2 || y > 2)).toBe(true);
      expect(game.moves.length).toBeGreaterThan(9);
    });
  });
});
