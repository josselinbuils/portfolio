import { type Position } from '@/platform/interfaces/Position';

import {
  type GameResult,
  type Player,
  type Referee,
} from '../../shared/interfaces';
import { type Mark, type Memory, type Move, type Ship } from '../interfaces';
import { Sea } from './Sea';

export type Shot = Position<number> & { mark: Mark; player: Player };

export class Game implements Referee<Move> {
  /** Shots of both players, the fleets being placed before. */
  readonly history: Shot[] = [];
  result?: GameResult;
  /** The sea of each player, once the fleet is placed. */
  readonly seas: Partial<Record<Player, Sea>> = {};
  turn: Player = 'user';

  constructor(
    private readonly firstPlayer: Player,
    /** What the computer knows from the previous games. */
    readonly memory: Memory,
  ) {}

  play(move: Move): void {
    const player = this.turn;
    const opponent = player === 'user' ? 'computer' : 'user';

    if (this.seas[player] === undefined) {
      this.seas[player] = new Sea(move as Ship[]);
      this.turn = player === 'user' ? 'computer' : this.firstPlayer;
      return;
    }
    const { x, y } = move as Position<number>;
    const sea = this.seas[opponent] as Sea;

    this.history.push({ mark: sea.shoot({ x, y }), player, x, y });

    if (sea.getSizesAfloat().length === 0) {
      this.result = player === 'user' ? 'won' : 'lost';
    } else {
      this.turn = opponent;
    }
  }

  /** @returns The same game after its first shots only. */
  rewind(shotCount: number): Game {
    const { computer, user } = this.seas;
    const game = new Game(this.firstPlayer, this.memory);

    if (user && computer) {
      game.play(user.fleet);
      game.play(computer.fleet);
      this.history.slice(0, shotCount).forEach((shot) => game.play(shot));
    }
    return game;
  }
}
