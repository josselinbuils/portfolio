import { type PlayedGame, type Referee } from '../interfaces';
import { getScore } from './playSeries';

export function getScoreText(games: PlayedGame<Referee<never>>[]): string {
  const { lost, won } = getScore(games);
  return `${won} to ${lost}`;
}
