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
 * An illegal move, or more than 1 second to play, stops everything. The double
 * arrow beside the console switches to full speed.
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
    content: `\
/*
 * Hello 🖖 Today, we will try to sink the fleet of the computer in a Battleship
 * game!
 *
 * When a new game starts, you have to place 5 ships, of sizes 5, 4, 3, 3 and 2,
 * in a grid of 10x10. A ship goes right from its position, or down if it is
 * vertical. Ships can touch each other but not overlap.
 *
 * When it is your turn to shoot, you will receive the grid of your shots which
 * is an array of arrays (1 by row) containing the following marks:
 * - '' is a cell where you did not shoot.
 * - 'miss' is a cell without any ship.
 * - 'hit' is a cell of a ship which is still afloat.
 * - 'sunk' is a cell of a ship whose cells have all been hit.
 *
 * You will also receive:
 * - computerShots: the positions of the shots of the computer in this game.
 * - sizes: the sizes of the ships that you still have to sink.
 * - timeLeft(): the time left to shoot, in milliseconds.
 *
 * There are 5 levels to choose. Each execution plays 100 games, where each
 * player starts in turn: win 60 of them. Your variables are kept from one game
 * to the next. An illegal fleet or shot, or more than 1 second to answer, stops
 * everything. The double arrow beside the console switches to full speed.
 *
 * The goal is to implement an AI to beat the computer 🏅
 */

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
