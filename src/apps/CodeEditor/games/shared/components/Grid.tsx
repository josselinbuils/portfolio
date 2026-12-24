import { type FunctionComponent } from 'preact';
import { type PropsWithChildren } from 'preact/compat';

import { type Position } from '@/platform/interfaces/Position';

import { getGridPath, getLinePositions, VIEW_SIZE } from './helpers/layout';

export type GridProps = PropsWithChildren<{
  lastMove?: Position<number>;
  size: number;
}>;

/** Lines and marks of a grid, to put in the SVG image of a board. */
export const Grid: FunctionComponent<GridProps> = ({
  children,
  lastMove,
  size,
}) => {
  const cellSize = VIEW_SIZE / size;

  return (
    <>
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
        d={getGridPath(getLinePositions(size))}
        strokeWidth={size === 3 ? 2 : 8 / size}
      />
      {children}
    </>
  );
};
