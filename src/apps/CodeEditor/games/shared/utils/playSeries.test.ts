import { describe, expect, it, vi } from 'vitest';

import {
  type GameResult,
  type PlayedGame,
  type Player,
  type Referee,
} from '../interfaces';
import { getScore, playSeries, type SeriesOptions } from './playSeries';

describe('playSeries', () => {
  /** Won by the first player who plays 1. */
  class Game implements Referee<number> {
    history: number[] = [];
    result?: GameResult;
    turn: Player = 'user';

    play(move: number): void {
      if (move > 1) {
        throw new Error('Illegal move.');
      }
      this.history.push(move);

      if (move === 1) {
        this.result = this.turn === 'user' ? 'won' : 'lost';
      }
      this.turn = this.turn === 'user' ? 'computer' : 'user';
    }
  }

  const level = { gameCount: 3, id: 7 };

  function play(
    user: (game: Game) => Promise<number>,
    options: Partial<SeriesOptions<number, Game>> = {},
  ) {
    return playSeries<number, Game>({
      level,
      players: { computer: () => Promise.resolve(0), user },
      startGame: () => new Game(),
      ...options,
    });
  }

  it('plays all the games of the level', async () => {
    const onProgress = vi.fn<(games: PlayedGame<Game>[]) => void>();
    const games = await play(
      ({ history }) => Promise.resolve(history.length === 2 ? 1 : 0),
      { onProgress },
    );

    expect(getScore(games)).toEqual({ drawn: 0, lost: 0, won: 3 });
    expect(games.map(({ times }) => times.length)).toEqual([3, 3, 3]);
    expect(onProgress).toHaveBeenLastCalledWith(games);
  });

  it('pauses before each move, and at the end of each game', async () => {
    const pause = vi.fn<(game: Game) => Promise<void>>(() => Promise.resolve());
    const moves: number[] = [];
    await play(
      ({ history }) => {
        moves.push(pause.mock.calls.length);
        return Promise.resolve(history.length === 2 ? 1 : 0);
      },
      { level: { ...level, gameCount: 2 }, pause },
    );

    expect(moves).toEqual([1, 3, 5, 7]);
    expect(pause).toHaveBeenCalledTimes(8);
  });

  it('is stopped by an illegal move', async () => {
    await expect(play(() => Promise.resolve(2))).rejects.toThrow(
      'Illegal move.\n    at level 7, game 1, move 1',
    );
  });

  it('is stopped by a late move', async () => {
    vi.useFakeTimers();

    try {
      const onError = vi.fn<(error: Error) => void>();
      play(() => new Promise(() => {})).catch(onError);

      await vi.advanceTimersByTimeAsync(1000);
      expect(onError).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(100);
      expect(onError.mock.lastCall?.[0].message).toMatch('Too slow');
    } finally {
      vi.useRealTimers();
    }
  });

  it('is stopped by its signal', async () => {
    const controller = new AbortController();
    const reason = new Error('Stopped.');
    const series = play(
      () => {
        controller.abort(reason);
        return Promise.resolve(0);
      },
      { signal: controller.signal },
    );
    await expect(series).rejects.toBe(reason);
  });
});
