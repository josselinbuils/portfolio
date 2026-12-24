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
/*
 * Hello 🖖 Today, we will try to beat the computer in a Tic Tac Toe game!
 *
 * When it is your turn to play, you will receive the grid which is an array of
 * arrays (1 by line) containing the following marks:
 * - 'x' is the mark of the computer.
 * - 'o' is your mark.
 * - '' is an empty case.
 *
 * Here is an example of grid:
 * [
 *   ['o', '', ''], // Row 1
 *   ['', 'x', ''], // Row 2
 *   ['x', '', ''], // Row 3
 * ]
 *
 * You will also receive:
 * - inARow: the number of marks to align.
 * - moves: the positions where you can put your mark.
 * - timeLeft(): the time left to play, in milliseconds.
 *
 * There are 6 levels, to choose above the grid. Each execution plays 20 games:
 * win more of them than you lose. On level 2, it plays 100: lose none of them.
 * An illegal move, or more than 1 second to play, stops everything.
 *
 * Levels 5 and 6 have nine 3x3 grids in one. Where you play in a small grid
 * chooses the small grid where the computer has to play next, and vice versa. If
 * it is already won or full, any other one can be played. Win 3 small grids in a
 * row to win the game.
 *
 * The goal is to implement an AI to beat the computer 🏅
 */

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
`,
    language: 'typescript',
    loadGame: async () =>
      (await import('../games/TicTacToe/ticTacToe')).ticTacToe,
    name: 'ticTacToe.ts',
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
