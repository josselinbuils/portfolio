import { type PlayedGame } from '../interfaces';
import { type MatchState } from './createMatch';

export type ShownGame = {
  gameIndex: number;
  isLive: boolean;
  moveCount: number;
  played: PlayedGame | undefined;
};

/** @returns The game chosen by the user, else the one in progress. */
export function getShownGame({
  games,
  isRunning,
  view,
}: Pick<MatchState, 'games' | 'isRunning' | 'view'>): ShownGame {
  const gameIndex = view?.gameIndex ?? Math.max(0, games.length - 1);
  const played = games.at(gameIndex);

  return {
    gameIndex,
    isLive: isRunning && view === undefined,
    moveCount: view?.moveCount ?? played?.game.history.length ?? 0,
    played,
  };
}
