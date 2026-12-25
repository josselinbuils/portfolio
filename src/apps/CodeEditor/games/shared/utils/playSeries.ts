import { TURN_TIME_MS } from '../../../utils/sandbox/Sandbox';
import {
  type GameResult,
  type Level,
  type PlayedGame,
  type Player,
  type Referee,
  type Score,
} from '../interfaces';

/** Time for a move to go from the code of the user to the referee. */
const TRANSFER_TIME_MS = 100;

export type SeriesOptions<Move, Game extends Referee<Move>> = {
  level: Pick<Level, 'gameCount' | 'id'>;
  /** Called before each move, and at the end. */
  onProgress?: (games: PlayedGame<Game>[]) => void;
  /** Lets the user see a game before its next move, or its end. */
  pause?: (game: Game) => Promise<void>;
  players: Record<Player, (game: Game) => Promise<Move>>;
  signal?: AbortSignal;
  startGame: (index: number) => Game;
};

export function getScore(games: PlayedGame<Referee<never>>[]): Score {
  const count = (result: GameResult) =>
    games.filter(({ game }) => game.result === result).length;

  return { drawn: count('drawn'), lost: count('lost'), won: count('won') };
}

export function getSlowestTime(games: PlayedGame<unknown>[]): number {
  return Math.max(...games.map(({ slowestTime }) => slowestTime));
}

/** @throws When the user plays an illegal move, or too late. */
export async function playSeries<Move, Game extends Referee<Move>>({
  level,
  onProgress,
  pause,
  players,
  signal,
  startGame,
}: SeriesOptions<Move, Game>): Promise<PlayedGame<Game>[]> {
  const games: PlayedGame<Game>[] = [];

  async function show(game: Game): Promise<void> {
    onProgress?.([...games]);
    await pause?.(game);
    signal?.throwIfAborted();
  }

  while (games.length < level.gameCount) {
    const game = startGame(games.length);
    const playedGame: PlayedGame<Game> = {
      game,
      slowestTime: 0,
      times: game.history.map(() => undefined),
    };
    games.push(playedGame);

    while (game.result === undefined) {
      await show(game);
      const isUserTurn = game.turn === 'user';
      const moveCount = game.history.length;
      const startTime = performance.now();

      try {
        const move = players[game.turn](game);
        game.play(await (isUserTurn ? limitTime(move) : move));
      } catch (error) {
        signal?.throwIfAborted();
        throw new Error(
          `${(error as Error).message}\n    at level ${level.id}, game ${games.length}, move ${moveCount + 1}`,
          { cause: error },
        );
      }
      signal?.throwIfAborted();

      const time = performance.now() - startTime;

      if (isUserTurn) {
        playedGame.slowestTime = Math.max(playedGame.slowestTime, time);
      }
      if (game.history.length > moveCount) {
        playedGame.times.push(time);
      }
    }
    await show(game);
  }

  return games;
}

async function limitTime<T>(promise: Promise<T>): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new Error('Too slow: the move took more than 1 second.')),
      TURN_TIME_MS + TRANSFER_TIME_MS,
    );
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
}
