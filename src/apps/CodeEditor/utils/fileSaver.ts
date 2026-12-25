import { type EditorFile } from '../interfaces/EditorFile';

const STORAGE_KEY = 'codeEditor';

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
    name: 'shared.ts',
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

type SaveState = {
  files: Omit<EditorFile, 'loadGame'>[];
};

function loadFiles(): EditorFile[] {
  const stored = localStorage.getItem(STORAGE_KEY);

  if (stored !== null) {
    const files = [];
    const storedFiles =
      (JSON.parse(stored) as Partial<SaveState> | null)?.files ?? [];

    // Reorders the default files if it changed
    for (const file of defaultFiles) {
      const storedFileIndex = storedFiles.findIndex(
        ({ name }) => name === file.name,
      );

      files.push(
        storedFileIndex !== -1
          ? { ...file, ...storedFiles.splice(storedFileIndex, 1)[0] }
          : file,
      );
    }
    files.push(...storedFiles);

    return files;
  }
  return defaultFiles;
}

function saveFiles(files: EditorFile[]): void {
  files = files.filter(({ shared }) => !shared);

  const saveState: SaveState = {
    files: files.map(({ loadGame, ...file }) => file),
  };

  if (files.length > 0) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saveState));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}
