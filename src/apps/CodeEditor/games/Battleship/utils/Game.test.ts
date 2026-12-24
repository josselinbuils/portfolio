import { describe, expect, it } from 'vitest';

import { type Position } from '@/platform/interfaces/Position';

import { type Ship } from '../interfaces';
import { createSeries } from './createSeries';
import { type Game } from './Game';

describe('Game', () => {
  /** Ships at the start of every other row. */
  const fleet: Ship[] = [5, 4, 3, 3, 2].map((size, index) => ({
    size,
    x: 0,
    y: index * 2,
  }));

  function start(userFleet = fleet): Game {
    const game = createSeries()(1);

    game.play(userFleet);
    game.play(fleet);
    return game;
  }

  function change(ship: Partial<Ship>, index = 0): Ship[] {
    return fleet.with(index, { ...fleet[index], ...ship });
  }

  it('starts once both fleets are placed', () => {
    const game = createSeries()(1);

    expect(game.turn).toBe('user');
    game.play(fleet);
    expect(game.turn).toBe('computer');
    game.play(fleet);
    expect(game.turn).toBe('computer');
    game.play({ x: 0, y: 0 });
    expect(game.turn).toBe('user');
    expect(game.history).toEqual([
      { mark: 'hit', player: 'computer', x: 0, y: 0 },
    ]);
  });

  it('lets ships touch each other', () => {
    expect(() => start(change({ y: 1 }))).not.toThrow();
    expect(() => start(change({ vertical: true, x: 9, y: 5 }))).not.toThrow();
  });

  it.each<[reason: string, message: string, fleet: unknown]>([
    ['missing', 'not none', null],
    ['too small', 'not 5, 4, 3, 3', fleet.slice(0, 4)],
    ['of other sizes', 'not 4, 4, 3, 3, 2', change({ size: 4 })],
    ['incomplete', 'sizes 5, 4, 3, 3, 2', [...fleet.slice(0, 4), null]],
    ['out of the grid', '5 in position { x: 6, y: 0 }', change({ x: 6 })],
    ['too low', '{ x: 0, y: 6 }', change({ vertical: true, y: 6 })],
    ['between two cells', '{ x: 0.5, y: 0 }', change({ x: 0.5 })],
    [
      'overlapping',
      'Two ships are in position { x: 0, y: 2 }',
      change({ y: 2 }),
    ],
  ])('refuses a fleet that is %s', (_, message, userFleet) => {
    expect(() => start(userFleet as Ship[])).toThrow(message);
  });

  it('refuses illegal shots', () => {
    const game = start();
    const shoot = (x: unknown, y: unknown) => () =>
      game.play({ x, y } as Position<number>);

    shoot(3, 3)();
    shoot(3, 3)();
    expect(shoot(3, 3)).toThrow('already shot in position { x: 3, y: 3 }');
    expect(shoot(10, 0)).toThrow('no cell in position { x: 10, y: 0 }');
    expect(shoot(0, -1)).toThrow('no cell');
    expect(shoot('1', 1)).toThrow('no cell');
    expect(shoot(undefined, undefined)).toThrow('no cell');
    expect(game.history).toHaveLength(2);
  });

  it('is won by the first player who sinks the other fleet', () => {
    const game = start();
    const cells = fleet.flatMap(({ size, y }) =>
      Array.from({ length: size }, (_, x) => ({ x, y })),
    );

    game.play({ x: 9, y: 9 });
    cells.slice(0, 5).forEach((cell, index) => {
      game.play(cell);
      game.play({ x: index, y: 9 });
    });
    expect(game.seas.computer?.marks[0].slice(0, 6)).toEqual([
      ...Array<string>(5).fill('sunk'),
      '',
    ]);
    expect(game.seas.computer?.getSizesAfloat()).toEqual([4, 3, 3, 2]);

    cells.slice(5).forEach((cell, index) => {
      expect(game.result).toBeUndefined();
      game.play(cell);

      if (index < cells.length - 6) {
        game.play({ x: index % 10, y: index < 10 ? 7 : 5 });
      }
    });
    expect(game.result).toBe('won');
  });

  it('is rewound without being changed', () => {
    const game = start();

    game.play({ x: 0, y: 0 });
    game.play({ x: 1, y: 1 });

    const rewound = game.rewind(1);

    expect(rewound.history).toEqual(game.history.slice(0, 1));
    expect(rewound.turn).toBe('user');
    expect(rewound.seas.computer?.marks.flat().join('')).toBe('');
    expect(game.history).toHaveLength(2);
  });
});
