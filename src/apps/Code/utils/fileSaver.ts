import { computeHash } from '@/platform/utils/computeHash';

import { SHARED_FILENAME } from '../constants';
import { type EditorFile } from '../interfaces/EditorFile';

const STORAGE_KEY = 'codeEditor';

/** Hashes of the default contents that the current ones have replaced. */
const OUTDATED_CONTENT_HASHES = [
  '-ur7ml7',
  'nxzeko',
  '-enxa4s',
  'kb8bic',
  'riq0fu',
];

const defaultFiles: EditorFile[] = [
  {
    content: `\
// Rewrite the for loop without the await keyword and keep the same behaviour

(async () => {
  for (let i = 0; i < 5; i++) {
    await sleep(i * 1000);
    console.log(i);
  }
})();

function sleep(timeMs: number) {
  return new Promise((resolve) => setTimeout(resolve, timeMs));
}
`,
    language: 'typescript',
    name: SHARED_FILENAME,
    shared: true,
  },
  {
    content: `\
const { onMyTurn, placeMyMark, start } = window.ticTacToe;

onMyTurn((grid, { moves }) => {
  for (let i = 0; i < 3; i++) {
    if (grid[i][0] === 'x' && grid[i][1] === 'x' && grid[i][2] === '') {
      placeMyMark(2, i);
      return;
    } else if (grid[i][0] === 'x' && grid[i][1] === '' && grid[i][2] === 'x') {
      placeMyMark(1, i);
      return;
    } else if (grid[i][0] === '' && grid[i][1] === 'x' && grid[i][2] === 'x') {
      placeMyMark(0, i);
      return;
    }
  }
  placeMyMark(moves[0].x, moves[0].y);
});

start();

type Mark = 'x' | 'o' | '';
type Grid = Mark[][];
type Turn = {
  inARow: number;
  moves: { x: number; y: number }[];
  timeLeft(): number;
};

interface Window {
  ticTacToe: {
    onMyTurn(callback: (grid: Grid, turn: Turn) => unknown): void;
    placeMyMark(x: number, y: number): void;
    start(): void;
  };
}
`,
    language: 'typescript',
    loadGame: async () =>
      (await import('../games/TicTacToe/ticTacToe')).ticTacToe,
    name: 'ticTacToe.ts',
    shared: false,
  },
  {
    content: `\
const { onMyTurn, onNewGame, placeMyFleet, shoot, start } = window.battleship;

onNewGame((sizes) => {
  placeMyFleet(sizes.map((size, index) => ({ size, x: 0, y: index * 2 })));
});

onMyTurn((grid) => {
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 10; x++) {
      if (grid[y][x] === '') {
        shoot(x, y);
        return;
      }
    }
  }
});

start();

type Mark = '' | 'miss' | 'hit' | 'sunk';
type Grid = Mark[][];
type Position = { x: number; y: number };
type Ship = Position & { size: number; vertical?: boolean };
type Turn = {
  computerShots: Position[];
  sizes: number[];
  timeLeft(): number;
};

interface Window {
  battleship: {
    onMyTurn(callback: (grid: Grid, turn: Turn) => unknown): void;
    onNewGame(callback: (sizes: number[]) => unknown): void;
    placeMyFleet(ships: Ship[]): void;
    shoot(x: number, y: number): void;
    start(): void;
  };
}
`,
    language: 'typescript',
    loadGame: async () =>
      (await import('../games/Battleship/battleship')).battleship,
    name: 'battleship.ts',
    shared: false,
  },
  {
    content: '',
    language: 'typescript',
    name: 'local.ts',
    shared: false,
  },
];

export const fileSaver = {
  defaultFiles,
  loadFiles,
  saveFiles,
};

/** As it is kept, here or on the site. */
export type StoredFile = Omit<EditorFile, 'loadGame'>;

type SaveState = {
  files: StoredFile[];
};

/** Untouched files are not stored, so that they follow the default ones. */
export function getFilesToStore(files: EditorFile[]): StoredFile[] {
  return files
    .filter((file) => !file.shared && !isUntouched(file))
    .map(({ loadGame, ...file }) => file);
}

/** With the default files. They are all copies, as their content is changed. */
export function restoreFiles(storedFiles: StoredFile[]): EditorFile[] {
  storedFiles = storedFiles.filter(
    ({ content }) => !OUTDATED_CONTENT_HASHES.includes(computeHash(content)),
  );

  return [
    ...defaultFiles.map((file) => ({
      ...file,
      ...storedFiles.find(({ name }) => name === file.name),
    })),
    ...storedFiles
      .filter(({ name }) => !defaultFiles.some((file) => file.name === name))
      .map((file) => ({ ...file })),
  ];
}

function isUntouched({ content, name }: EditorFile): boolean {
  return defaultFiles.some(
    (file) => file.name === name && file.content === content,
  );
}

function loadFiles(): EditorFile[] {
  const stored = JSON.parse(
    localStorage.getItem(STORAGE_KEY) ?? 'null',
  ) as Partial<SaveState> | null;

  return restoreFiles(stored?.files ?? []);
}

function saveFiles(files: EditorFile[]): void {
  const saveState: SaveState = { files: getFilesToStore(files) };

  if (saveState.files.length > 0) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saveState));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}
