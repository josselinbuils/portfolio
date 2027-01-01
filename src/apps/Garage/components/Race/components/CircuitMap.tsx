import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type Vehicle } from '../../../vehicles';
import { CIRCUIT } from '../engine/circuit';
import { type RankedRacer } from '../helpers/RaceSession';
import classes from '../Race.module.css';

export type CircuitMapProps = {
  className: string;
  ranking: RankedRacer[];
  vehicle: Vehicle;
};

const MARGIN = 16;
const PATH = `M${CIRCUIT.steps.map(({ x, z }) => `${x.toFixed()} ${z.toFixed()}`).join('L')}Z`;
const LEFT = Math.min(...CIRCUIT.steps.map(({ x }) => x)) - MARGIN;
const TOP = Math.min(...CIRCUIT.steps.map(({ z }) => z)) - MARGIN;
const WIDTH = Math.max(...CIRCUIT.steps.map(({ x }) => x)) + MARGIN - LEFT;
const HEIGHT = Math.max(...CIRCUIT.steps.map(({ z }) => z)) + MARGIN - TOP;

/** The track seen from above, with the vehicles on it. */
export const CircuitMap: FunctionComponent<CircuitMapProps> = ({
  className,
  ranking,
  vehicle,
}) => (
  <svg
    aria-hidden="true"
    className={className}
    viewBox={`${LEFT} ${TOP} ${WIDTH} ${HEIGHT}`}
  >
    <path className={classes.mapEdge} d={PATH} />
    <path className={classes.mapRoad} d={PATH} />
    {ranking
      // The one of the visitor is above the others
      .toSorted(
        (a, b) => Number(a.vehicle === vehicle) - Number(b.vehicle === vehicle),
      )
      .map((racer) => (
        <circle
          className={cn({ [classes.isMine]: racer.vehicle === vehicle })}
          cx={racer.x}
          cy={racer.z}
          key={racer.vehicle.id}
          r={racer.vehicle === vehicle ? 11 : 8.5}
        />
      ))}
  </svg>
);
