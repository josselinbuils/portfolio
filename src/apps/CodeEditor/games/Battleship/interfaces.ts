import { type Position } from '@/platform/interfaces/Position';

/** What a player knows about a cell of the other one. */
export type Mark = '' | 'hit' | 'miss' | 'sunk';

/** What the computer remembers of the previous games, for each cell. */
export type Memory = {
  /** How early the user shot there, the highest being the earliest. */
  earliness: number[];
  gameCount: number;
  /** Shots of the computer, and those which found a ship. */
  hits: number[];
  shots: number[];
};

/** The fleet of a player first, then a shot at each turn. */
export type Move = Position<number> | Ship[];

export type Ship = Position<number> & {
  size: number;
  /** Goes down from its position instead of right. */
  vertical?: boolean;
};
