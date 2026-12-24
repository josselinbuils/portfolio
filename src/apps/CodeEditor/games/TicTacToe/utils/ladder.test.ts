import { describe, expect, it } from 'vitest';

import { type Position } from '@/platform/interfaces/Position';

import { type Score } from '../../shared/interfaces';
import { getScore, playSeries } from '../../shared/utils/playSeries';
import { LEVELS } from '../levels';
import { getComputerMove } from './computer/getComputerMove';
import { findLineMove } from './computer/helpers/findLineMove';
import { findNestedMove } from './computer/helpers/findNestedMove';
import { findPerfectMove } from './computer/helpers/findSmallGridMove';
import { createSeries } from './createSeries';
import { type Game } from './Game';

describe('TicTacToe levels', () => {
  type Play = (game: Game) => Position<number>;

  /** @returns The same numbers for the same seed (mulberry32). */
  function createRandom(seed: number): () => number {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Plays a level with the same random numbers each time. */
  async function play(
    levelId: number,
    createPlay: (random: () => number) => Play,
    gameCount = LEVELS[levelId - 1].gameCount,
  ): Promise<{ games: Game[]; isBeaten: boolean; score: Score }> {
    const level = { ...LEVELS[levelId - 1], gameCount };
    const random = createRandom(1);
    const playUser = createPlay(random);

    const playedGames = await playSeries<Position<number>, Game>({
      level,
      players: {
        computer: ({ history }) =>
          Promise.resolve(
            getComputerMove({ history, levelId, rules: level }, random),
          ),
        user: (game) => Promise.resolve(playUser(game)),
      },
      startGame: createSeries(level, random),
    });
    const score = getScore(playedGames);

    return {
      games: playedGames.map(({ game }) => game),
      isBeaten: level.isBeaten(score),
      score,
    };
  }

  const playFirstMove: Play = ({ moves }) => moves[0];

  it('lets each player start in turn, from the same openings', async () => {
    const { games } = await play(5, () => playFirstMove, 4);
    const openings = games.map(({ history }) => history.slice(0, 4));

    expect(openings[0]).toEqual(openings[1]);
    expect(openings[2]).toEqual(openings[3]);
    expect(openings[0]).not.toEqual(openings[2]);
    expect(games.map(({ grid, history: [{ x, y }] }) => grid[y][x])).toEqual([
      'o',
      'x',
      'o',
      'x',
    ]);
  });

  it.each<[levelId: number, expected: Score]>([
    [1, { drawn: 2, lost: 18, won: 0 }],
    [2, { drawn: 0, lost: 100, won: 0 }],
    [3, { drawn: 0, lost: 20, won: 0 }],
    [4, { drawn: 0, lost: 20, won: 0 }],
  ])('loses level %i with the first free cell', async (levelId, expected) => {
    const { isBeaten, score } = await play(levelId, () => playFirstMove);

    expect(score).toEqual(expected);
    expect(isBeaten).toBe(false);
  });

  const playPerfectly =
    (random: () => number): Play =>
    ({ history }) =>
      findPerfectMove(history, random);

  const searchLines =
    (levelId: number, depth: number) =>
    (random: () => number): Play =>
    ({ history }) =>
      findLineMove(LEVELS[levelId - 1], history, {
        depth,
        noise: 0,
        random,
        width: 8,
      });

  const searchNested =
    (playouts: number) =>
    (random: () => number): Play =>
    ({ history }) =>
      findNestedMove(history, { playouts, random, winsGrids: true });

  // Fewer games where they are long
  it.each<
    [
      levelId: number,
      expected: Score,
      createPlay: (random: () => number) => Play,
      gameCount?: number,
    ]
  >([
    [1, { drawn: 11, lost: 0, won: 9 }, playPerfectly],
    [2, { drawn: 100, lost: 0, won: 0 }, playPerfectly],
    [3, { drawn: 0, lost: 2, won: 18 }, searchLines(3, 4)],
    [4, { drawn: 0, lost: 0, won: 4 }, searchLines(4, 6), 4],
    [5, { drawn: 0, lost: 1, won: 3 }, searchNested(15_000), 4],
    [6, { drawn: 0, lost: 0, won: 2 }, searchNested(60_000), 2],
  ])(
    'loses level %i to a better player',
    { timeout: 60_000 },
    async (levelId, expected, createPlay, gameCount) => {
      const { isBeaten, score } = await play(levelId, createPlay, gameCount);

      expect(score).toEqual(expected);
      expect(isBeaten).toBe(true);
    },
  );
});
