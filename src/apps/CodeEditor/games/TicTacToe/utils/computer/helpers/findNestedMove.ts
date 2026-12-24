import { type Position } from '@/platform/interfaces/Position';

import { NestedBoard } from '../../NestedBoard';

const EXPLORATION = 0.9;

export type NestedSearchOptions = {
  /** Number of games played in each search. */
  playouts: number;
  random: () => number;
  /** Whether small grids are won as soon as possible in these games. */
  winsGrids: boolean;
};

type Node = {
  children?: Node[];
  move: number;
  /** Games won, a draw counting for half. */
  score: number;
  visits: number;
};

/** @returns The move of the next player that wins the most random games. */
export function findNestedMove(
  history: Position<number>[],
  { playouts, random, winsGrids }: NestedSearchOptions,
): Position<number> {
  const board = new NestedBoard();
  const player = history.length % 2;
  const root = createNode(-1);
  const playedBoard = new NestedBoard();

  history.forEach((position, index) =>
    board.play(NestedBoard.toMove(position), index % 2),
  );

  for (let i = 0; i < playouts; i++) {
    const path = [root];
    let currentPlayer = player;
    let node = root;
    let result: ReturnType<NestedBoard['play']>;

    playedBoard.copy(board);

    while (node.children !== undefined && result === undefined) {
      node = selectChild(node, node.children, random);
      path.push(node);
      result = playedBoard.play(node.move, currentPlayer);
      currentPlayer = 1 - currentPlayer;
    }

    if (result === undefined) {
      node.children = playedBoard.getMoves().map(createNode);
    }

    while (result === undefined) {
      const winningMove = winsGrids
        ? playedBoard.findGridWinningMove(currentPlayer)
        : -1;

      result = playedBoard.play(
        winningMove === -1 ? playedBoard.getRandomMove(random) : winningMove,
        currentPlayer,
      );
      currentPlayer = 1 - currentPlayer;
    }

    const winner = 1 - currentPlayer;

    path.forEach((pathNode, depth) => {
      const nodePlayer = depth % 2 === 1 ? player : 1 - player;

      pathNode.visits++;
      pathNode.score += result === 'draw' ? 0.5 : Number(winner === nodePlayer);
    });
  }

  const { move } = root.children!.reduce((best, child) =>
    child.visits > best.visits ? child : best,
  );
  return NestedBoard.toPosition(move);
}

function createNode(move: number): Node {
  return { move, score: 0, visits: 0 };
}

/** @returns The child with the best balance between results and novelty. */
function selectChild(
  { visits }: Node,
  children: Node[],
  random: () => number,
): Node {
  const logVisits = Math.log(visits + 1);
  let bestChild = children[0];
  let bestValue = -1;

  for (const child of children) {
    const value =
      child.visits === 0
        ? 10 + random()
        : child.score / child.visits +
          EXPLORATION * Math.sqrt(logVisits / child.visits);

    if (value > bestValue) {
      bestChild = child;
      bestValue = value;
    }
  }
  return bestChild;
}
