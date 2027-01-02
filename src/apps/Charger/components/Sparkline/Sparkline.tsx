import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { getChargePower, MAX_POWER_W } from '../../utils/getChargePower';
import {
  type EndedCharge,
  getChargeDuration,
} from '../../utils/summariseCharges';
import classes from './Sparkline.module.css';

/** In the units of the drawing, which is stretched. */
const HEIGHT = 30;
const WIDTH = 1000;

export type SparklineProps = {
  charge: EndedCharge;
  now: number;
  scaleMs: number;
};

/** Power of a charge. Without readings, it only shows how long it was. */
export const Sparkline: FunctionComponent<SparklineProps> = ({
  charge,
  now,
  scaleMs,
}) => {
  const {
    charge: { start, status },
    end: { isCut },
  } = charge;
  const duration = getChargeDuration(charge, now);
  const points = getChargePower(charge.charge)
    .filter(({ time }) => time <= start + duration)
    .map(
      ({ power, time }) =>
        `${((time - start) / scaleMs) * WIDTH} ${(1 - Math.min(power / MAX_POWER_W, 1)) * HEIGHT}`,
    );
  const endX = (duration / scaleMs) * WIDTH;

  return (
    <span
      aria-hidden="true"
      className={cn(classes.sparkline, {
        [classes.cut]: isCut,
        [classes.running]: status === 'running' && !isCut,
      })}
    >
      <svg preserveAspectRatio="none" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        {points.length > 1 ? (
          <>
            <path
              className={classes.area}
              d={`M0 ${HEIGHT}L${points.join('L')}V${HEIGHT}Z`}
            />
            <path className={classes.line} d={`M${points.join('L')}`} />
          </>
        ) : (
          <rect
            className={classes.area}
            height={HEIGHT / 3}
            width={endX}
            y={(HEIGHT * 2) / 3}
          />
        )}
      </svg>
      {(isCut || status === 'running') && (
        <span
          className={classes.mark}
          style={{ left: `${(endX / WIDTH) * 100}%` }}
        />
      )}
    </span>
  );
};
