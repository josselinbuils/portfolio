import { type FunctionComponent } from 'preact';

import { type Position } from '@/platform/interfaces/Position';

import { Cross } from '../../shared/components/Cross';
import { Grid } from '../../shared/components/Grid';
import { VIEW_SIZE } from '../../shared/components/helpers/layout';
import { Round } from '../../shared/components/Round';
import { SEA_SIZE } from '../constants';
import { type Sea } from '../utils/Sea';
import { GRID_Y } from './helpers/layout';

const CELL_SIZE = VIEW_SIZE / SEA_SIZE;

export type SeaGridProps = {
  isFleetVisible: boolean;
  label: string;
  lastShot?: Position<number>;
  sea?: Sea;
  x: number;
};

export const SeaGrid: FunctionComponent<SeaGridProps> = ({
  isFleetVisible,
  label,
  lastShot,
  sea,
  x: gridX,
}) => (
  <g transform={`translate(${gridX} 0)`}>
    <text
      fill="var(--ce-text-primary)"
      fontSize={11}
      stroke="none"
      x={4}
      y={GRID_Y - 5}
    >
      {label}
    </text>
    <g transform={`translate(0 ${GRID_Y})`}>
      {isFleetVisible &&
        sea?.fleet.map(({ size, vertical, x, y }) => (
          <rect
            fill="rgb(195 195 195 / 25%)"
            height={CELL_SIZE * (vertical ? size : 1)}
            key={`${x}-${y}`}
            stroke="none"
            width={CELL_SIZE * (vertical ? 1 : size)}
            x={x * CELL_SIZE}
            y={y * CELL_SIZE}
          />
        ))}
      <Grid lastMove={lastShot} size={SEA_SIZE}>
        {sea?.marks.flatMap((row, y) =>
          row.map((mark, x) => {
            if (mark === '') {
              return null;
            }
            const Mark = mark === 'miss' ? Round : Cross;

            return (
              <Mark
                highlighted={mark === 'sunk'}
                // Cells never move
                // oxlint-disable-next-line react/no-array-index-key
                key={`${x}-${y}`}
                position={{ x, y }}
                size={SEA_SIZE}
              />
            );
          }),
        )}
      </Grid>
    </g>
  </g>
);
