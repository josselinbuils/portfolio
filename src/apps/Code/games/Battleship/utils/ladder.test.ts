import { describe, expect, it } from 'vitest';

import { createRandom } from '@/apps/shared/utils/createRandom';
import { type Position } from '@/platform/interfaces/Position';

import { getScore, playSeries } from '../../shared/utils/playSeries';
import { FLEET_SIZES, SEA_SIZE } from '../constants';
import { type Memory, type Move, type Ship } from '../interfaces';
import { LEVELS } from '../levels';
import {
  type ComputerMoveRequest,
  getComputerMove,
} from './computer/getComputerMove';
import { drawFleet, drawHiddenFleet } from './computer/helpers/drawFleet';
import { findMostLikelyCell } from './computer/helpers/findCell';
import { SHIP_LIKELIHOOD } from './computer/helpers/placements';
import { createSeries } from './createSeries';
import { type Game } from './Game';
import { Sea } from './Sea';

describe('Battleship levels', () => {
  type Known = Omit<ComputerMoveRequest, 'isPlacing' | 'levelId'>;

  type User = {
    findCell: (known: Known) => number;
    placeFleet: (memory: Memory) => Ship[];
  };

  function toPosition(cell: number) {
    return { x: cell % SEA_SIZE, y: Math.floor(cell / SEA_SIZE) };
  }

  /** Plays a level with the same random numbers each time. */
  async function countWins(
    levelId: number,
    createUser: (random: () => number) => User,
  ): Promise<number> {
    const random = createRandom(1);
    const user = createUser(random);

    const games = await playSeries<Move, Game>({
      level: LEVELS[levelId - 1],
      players: {
        computer: ({ memory, seas }) =>
          Promise.resolve(
            getComputerMove(
              {
                isPlacing: seas.computer === undefined,
                levelId,
                marks: seas.user!.marks.flat(),
                memory: memory,
                sizes: seas.user!.getSizesAfloat(),
              },
              random,
            ),
          ),
        user: ({ memory, seas: { computer } }) =>
          Promise.resolve(
            computer === undefined
              ? user.placeFleet(memory)
              : toPosition(
                  user.findCell({
                    marks: computer.marks.flat(),
                    memory,
                    sizes: computer.getSizesAfloat(),
                  }),
                ),
          ),
      },
      startGame: createSeries(),
    });
    return getScore(games).won;
  }

  const playLevel =
    (levelId: number) =>
    (random: () => number): User => ({
      findCell: (known) => {
        const { x, y } = getComputerMove(
          { ...known, isPlacing: false, levelId },
          random,
        ) as Position<number>;

        return y * SEA_SIZE + x;
      },
      placeFleet: (memory) =>
        getComputerMove(
          { isPlacing: true, levelId, marks: [], memory, sizes: [] },
          random,
        ) as Ship[],
    });

  const playInOrder = (): User => ({
    findCell: ({ marks }) => marks.indexOf(''),
    placeFleet: () =>
      FLEET_SIZES.map((size, index) => ({ size, x: 0, y: index * 2 })),
  });

  it.each<
    [
      levelId: number,
      player: string,
      wins: number,
      () => (random: () => number) => User,
    ]
  >([
    [1, 'shots in the order of the cells', 13, () => playInOrder],
    [2, 'its own player', 55, () => playLevel(2)],
    [3, 'its own player', 52, () => playLevel(3)],
    [4, 'its own player', 58, () => playLevel(4)],
    [5, 'the player of level 4', 24, () => playLevel(4)],
  ])('is not lost by level %i to %s', async (levelId, _, wins, getUser) => {
    expect(await countWins(levelId, getUser())).toBe(wins);
    expect(wins).toBeLessThan(60);
  });

  /** Knows where the ships are hidden on level 4. */
  const seek = (random: () => number): User => {
    const heat = SHIP_LIKELIHOOD.map(() => 0);

    for (let i = 0; i < 100; i++) {
      for (const { size, vertical, x, y } of drawHiddenFleet(
        SHIP_LIKELIHOOD,
        200,
        random,
      )) {
        for (let j = 0; j < size; j++) {
          heat[(y + (vertical ? j : 0)) * SEA_SIZE + x + (vertical ? 0 : j)]++;
        }
      }
    }
    return {
      findCell: (known) => findMostLikelyCell(known, random, heat),
      placeFleet: () => drawHiddenFleet(SHIP_LIKELIHOOD, 200, random),
    };
  };

  /** Tries fleets against the memory of level 5, and keeps the longest to sink. */
  const outlast = (random: () => number): User => ({
    ...playLevel(3)(random),
    placeFleet: (memory) => {
      const countShots = (fleet: Ship[]) => {
        const sea = new Sea(fleet);
        let shotCount = 0;

        while (sea.getSizesAfloat().length > 0) {
          const marks = sea.marks.flat();
          const sizes = sea.getSizesAfloat();
          const cell = playLevel(5)(random).findCell({ marks, memory, sizes });

          sea.shoot(toPosition(cell));
          shotCount++;
        }
        return shotCount;
      };

      return Array.from({ length: 10 }, () => drawFleet(random))
        .map((fleet) => ({ fleet, shotCount: countShots(fleet) }))
        .reduce((best, tried) =>
          tried.shotCount > best.shotCount ? tried : best,
        ).fleet;
    },
  });

  it.each<
    [
      levelId: number,
      player: string,
      wins: number,
      () => (random: () => number) => User,
    ]
  >([
    [1, 'the player of level 2', 66, () => playLevel(2)],
    [2, 'the player of level 3', 75, () => playLevel(3)],
    [3, 'the player of level 4', 65, () => playLevel(4)],
    [4, 'a player who knows its hiding places', 78, () => seek],
    [5, 'a player who reads its memory', 91, () => outlast],
  ])('is lost by level %i to %s', async (levelId, _, wins, getUser) => {
    expect(await countWins(levelId, getUser())).toBe(wins);
    expect(wins).toBeGreaterThanOrEqual(60);
  });
});
