import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type Position } from '@/platform/interfaces/Position';

import { SEA_SIZE } from '../../constants';
import { type Sea } from '../../utils/Sea';
import {
  AXIS_SIZE,
  CELL_SIZE,
  GRID_SIZE,
  TITLE_HEIGHT,
} from '../helpers/layout';
import { getWarship } from './helpers/warships';
import classes from './SeaGrid.module.css';

const COORDINATES = Array.from({ length: SEA_SIZE }, (_, index) => index);

const EXPLOSION = `M ${COORDINATES.flatMap((index) =>
  [7, 3.5].map((radius, half) => {
    const angle = ((index * 2 + half) * Math.PI) / SEA_SIZE;
    return `${(Math.sin(angle) * radius).toFixed(1)} ${(Math.cos(angle) * radius).toFixed(1)}`;
  }),
).join(' L ')} Z`;

const LINES = COORDINATES.slice(1)
  .map((index) => index * CELL_SIZE)
  .map(
    (position) =>
      `M ${position} 0 V ${GRID_SIZE} M 0 ${position} H ${GRID_SIZE}`,
  )
  .join(' ');

const WAVES = [
  [14, 27],
  [88, 13],
  [152, 48],
  [47, 71],
  [112, 87],
  [170, 113],
  [8, 129],
  [74, 134],
  [131, 153],
  [35, 175],
  [95, 190],
  [166, 186],
]
  .map(([x, y]) => `M ${x} ${y} q 4 -5 8 0 q 4 5 8 0`)
  .join(' ');

export type SeaGridProps = {
  isFleetVisible: boolean;
  isRadar?: boolean;
  label: string;
  lastShot?: Position<number>;
  sea?: Sea;
};

export const SeaGrid: FunctionComponent<SeaGridProps> = ({
  isFleetVisible,
  isRadar = false,
  label,
  lastShot,
  sea,
}) => (
  <g className={cn(classes.seaGrid, { [classes.radar]: isRadar })}>
    <text className={classes.label} x={AXIS_SIZE} y={12}>
      {label}
    </text>
    <g transform={`translate(${AXIS_SIZE} ${TITLE_HEIGHT + AXIS_SIZE})`}>
      {COORDINATES.map((index) => (
        <g className={classes.coordinate} key={index}>
          <text x={(index + 0.5) * CELL_SIZE} y={-3}>
            {index}
          </text>
          <text x={-AXIS_SIZE / 2} y={(index + 0.5) * CELL_SIZE + 3}>
            {index}
          </text>
        </g>
      ))}
      <rect className={classes.water} height={GRID_SIZE} width={GRID_SIZE} />
      {isRadar ? (
        [1, 2, 3, 4].map((index) => (
          <circle
            className={classes.waves}
            cx={GRID_SIZE / 2}
            cy={GRID_SIZE / 2}
            key={index}
            r={(index * GRID_SIZE) / 8 - 1}
          />
        ))
      ) : (
        <path className={classes.waves} d={WAVES} />
      )}
      <path className={classes.lines} d={LINES} />
      {sea?.fleet.map(({ vertical, x, y }, index) => {
        const isSunk = sea.marks[y][x] === 'sunk';

        if (!isFleetVisible && !isSunk) {
          return null;
        }
        const { deck, hull } = getWarship(sea.fleet, index);

        return (
          <g
            className={cn(classes.ship, { [classes.sunk]: isSunk })}
            key={`${x}-${y}`}
            transform={
              vertical
                ? `translate(${(x + 1) * CELL_SIZE} ${y * CELL_SIZE}) rotate(90)`
                : `translate(${x * CELL_SIZE} ${y * CELL_SIZE})`
            }
          >
            <path d={hull} />
            <path className={classes.deck} d={deck} />
          </g>
        );
      })}
      {sea?.marks.flatMap((row, y) =>
        row.map(
          (mark, x) =>
            mark !== '' && (
              <g
                className={classes[mark]}
                // Cells never move
                // oxlint-disable-next-line react/no-array-index-key
                key={`${x}-${y}`}
                transform={getCenterTransform({ x, y })}
              >
                {mark === 'miss' ? <circle r={4.5} /> : <path d={EXPLOSION} />}
                <circle className={classes.peg} r={1.8} />
              </g>
            ),
        ),
      )}
      {lastShot && (
        <g transform={getCenterTransform(lastShot)}>
          <path
            className={classes.target}
            d="M -10 -5 V -10 H -5 M 5 -10 H 10 V -5 M 10 5 V 10 H 5 M -5 10 H -10 V 5"
            key={`${lastShot.x}-${lastShot.y}`}
          />
        </g>
      )}
    </g>
  </g>
);

function getCenterTransform({ x, y }: Position<number>): string {
  return `translate(${(x + 0.5) * CELL_SIZE} ${(y + 0.5) * CELL_SIZE})`;
}
