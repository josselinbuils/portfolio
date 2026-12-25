import { type Level } from '../shared/interfaces';
import { describeMissingWins } from '../shared/utils/describeMissingWins';
import { type Rules } from './interfaces';

export type TicTacToeLevel = Level &
  Rules & {
    /** Number of random moves at the start of a game. */
    openingLength: number;
  };

const WIN_MORE = {
  gameCount: 20,
  getGap: ({ lost, won }) => describeMissingWins(lost - won + 1),
  goal: 'win more of 20 games than you lose',
} satisfies Partial<Level>;

export const LEVELS: TicTacToeLevel[] = [
  {
    ...WIN_MORE,
    about:
      '3×3, three in a row. Completes a line, blocks yours, otherwise plays at random.',
    id: 1,
    inARow: 3,
    name: 'The blocker',
    openingLength: 0,
    size: 3,
  },
  {
    about: '3×3, three in a row. Knows every game to its end and never loses.',
    gameCount: 100,
    getGap: ({ lost }) => (lost > 0 ? `${lost} lost, none allowed` : undefined),
    goal: 'lose none of 100 games',
    id: 2,
    inARow: 3,
    name: 'The perfectionist',
    openingLength: 0,
    size: 3,
  },
  {
    ...WIN_MORE,
    about:
      '6×6, four in a row. Looks two moves ahead and counts the open lines.',
    id: 3,
    inARow: 4,
    name: 'The planner',
    openingLength: 0,
    size: 6,
  },
  {
    ...WIN_MORE,
    about:
      '11×11, five in a row. Looks three moves ahead, only where it matters.',
    id: 4,
    inARow: 5,
    name: 'The strategist',
    openingLength: 2,
    size: 11,
  },
  {
    ...WIN_MORE,
    about:
      'Nine 3×3 grids in one. Plays 3,000 random games in its head before each move.',
    id: 5,
    inARow: 3,
    name: 'The gambler',
    nested: true,
    openingLength: 4,
    size: 9,
  },
  {
    ...WIN_MORE,
    about:
      'Nine 3×3 grids in one. Plays 40,000 games in its head before each move.',
    id: 6,
    inARow: 3,
    name: 'The house',
    nested: true,
    openingLength: 4,
    size: 9,
  },
];
