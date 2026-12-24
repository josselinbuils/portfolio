import { type FunctionComponent } from 'preact';
import { type PropsWithChildren } from 'preact/compat';

import { type Position } from '@/platform/interfaces/Position';

import { type Rules } from '../interfaces';
import { type Mark } from '../utils/Game';
import { getLinePositions, VIEW_SIZE } from './helpers/layout';

const WON_GRID_COLORS = {
  o: 'rgb(41 185 173 / 25%)',
  x: 'rgb(195 195 195 / 15%)',
};

export type GridProps = PropsWithChildren<{
  lastMove?: Position<number>;
  rules: Rules;
  smallGridWinners: Mark[];
}>;

export const Grid: FunctionComponent<GridProps> = ({
  children,
  lastMove,
  rules: { nested, size },
  smallGridWinners,
}) => {
  const cellSize = VIEW_SIZE / size;
  const smallGridSize = VIEW_SIZE / 3;

  return (
    <svg
      aria-label="Grid"
      fill="#29b9ad"
      role="img"
      stroke="#29b9ad"
      strokeWidth={2}
      viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
    >
      {smallGridWinners.map(
        (winner, index) =>
          winner && (
            <rect
              fill={WON_GRID_COLORS[winner]}
              height={smallGridSize}
              // Small grids never move
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              stroke="none"
              width={smallGridSize}
              x={(index % 3) * smallGridSize}
              y={Math.floor(index / 3) * smallGridSize}
            />
          ),
      )}
      {!!lastMove && size > 3 && (
        <rect
          fill="var(--ce-bg-primary)"
          height={cellSize}
          stroke="none"
          width={cellSize}
          x={lastMove.x * cellSize}
          y={lastMove.y * cellSize}
        />
      )}
      <path
        d={getPath(getLinePositions(size))}
        strokeWidth={size === 3 ? 2 : 8 / size}
      />
      {nested && <path d={getPath([smallGridSize, smallGridSize * 2])} />}
      {children}
    </svg>
  );
};

/** Draws the same lines vertically and horizontally. */
function getPath(positions: number[]): string {
  return positions
    .map((position) => `M ${position} 2 v 180 M 2 ${position} h 180`)
    .join(' ');
}
