import { type GameDefinition, type Level, type Referee } from '../interfaces';

/** Checks the types of a game, then hides them from the shared code. */
export function defineGame<
  Move,
  Game extends Referee<Move>,
  GameLevel extends Level,
>(definition: GameDefinition<Move, Game, GameLevel>): GameDefinition {
  return definition as unknown as GameDefinition;
}
