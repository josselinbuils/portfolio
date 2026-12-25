import { type Level } from '../shared/interfaces';
import { describeMissingWins } from '../shared/utils/describeMissingWins';

const WIN_60 = {
  gameCount: 100,
  getGap: ({ won }) => describeMissingWins(60 - won),
  goal: 'win 60 of 100 games',
} satisfies Partial<Level>;

export const LEVELS: Level[] = [
  {
    ...WIN_60,
    about: 'Shoots at random, then around its hits until the ship sinks.',
    id: 1,
    name: 'The deckhand',
  },
  {
    ...WIN_60,
    about: 'Shoots one cell in two, then follows the line of its hits.',
    id: 2,
    name: 'The helmsman',
  },
  {
    ...WIN_60,
    about: 'Shoots where your ships have the most ways to fit.',
    id: 3,
    name: 'The cartographer',
  },
  {
    ...WIN_60,
    about:
      'Shoots the same way, and hides its ships where such a map is blind.',
    id: 4,
    name: 'The smuggler',
  },
  {
    ...WIN_60,
    about: 'Remembers where it found your ships, and where you shoot first.',
    id: 5,
    name: 'The spy',
  },
];
