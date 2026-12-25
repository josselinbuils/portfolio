import { type FunctionComponent } from 'preact';

import { type SandboxApi } from '../../utils/sandbox/interfaces';
import { type Sandbox } from '../../utils/sandbox/Sandbox';

export type BoardProps<Game, GameLevel> = {
  game: Game | undefined;
  level: GameLevel;
};

export type ComputerPlayer<Move, Game> = {
  askMove: (game: Game) => Promise<Move>;
  stop: () => void;
};

/** What the code of the user, the series and both layouts need from a game. */
export type GameDefinition<
  Move = unknown,
  Game extends Referee<Move> = Referee<Move>,
  GameLevel extends Level = Level,
> = {
  api: SandboxApi;
  askUser: (game: Game, level: GameLevel, ask: Sandbox['ask']) => Promise<Move>;
  Board: FunctionComponent<BoardProps<Game, GameLevel>>;
  /** Width of the board divided by its height. */
  boardRatio: number;
  /** Whether a game can end without a winner. */
  canBeDrawn: boolean;
  createComputer: (level: GameLevel) => ComputerPlayer<Move, Game>;
  /** @returns A function which starts the game of the given index. */
  createSeries: (level: GameLevel) => (index: number) => Game;
  /** @returns The mark of the player and the text of a move of the history. */
  describeMove: (game: Game, index: number) => [mark: string, text: string];
  /** @returns What the user has to know to write the code. */
  getRules: (level: GameLevel) => string[];
  levels: GameLevel[];
  /** Time between two moves, unless the user wants full speed. */
  moveIntervalMs: number;
  /** @returns The same game after its first moves only. */
  rewind: (game: Game, moveCount: number) => Game;
  storageKey: string;
};

/** Result for the user. */
export type GameResult = 'drawn' | 'lost' | 'won';

export type Level = {
  /** What the computer does. */
  about: string;
  gameCount: number;
  /** @returns What is missing to beat the level, nothing once it is beaten. */
  getGap: (score: Score) => string | undefined;
  /** What to do to beat the level. */
  goal: string;
  id: number;
  name: string;
};

export type PlayedGame<Game = Referee<unknown>> = {
  game: Game;
  /** Longest time taken by the user for a move, in milliseconds. */
  slowestTime: number;
  /** Milliseconds taken by each move of the history, none for the opening. */
  times: (number | undefined)[];
};

export type Player = 'computer' | 'user';

/** Applies the rules of a game, both players being asked in turn for a move. */
export type Referee<Move> = {
  readonly history: readonly unknown[];
  /** @throws When the move is illegal. */
  play: (move: Move) => void;
  readonly result?: GameResult;
  readonly turn: Player;
};

export type Score = Record<GameResult, number>;
