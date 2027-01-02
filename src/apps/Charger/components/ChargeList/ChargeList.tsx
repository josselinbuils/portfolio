import { type FunctionComponent } from 'preact';

import {
  formatDuration,
  formatHour,
  formatMetric,
  formatShortDay,
} from '../../utils/format';
import { getChargeEnergy } from '../../utils/getChargeEnergy';
import { getChargePower } from '../../utils/getChargePower';
import {
  type EndedCharge,
  getChargeDuration,
  getEndTone,
} from '../../utils/summariseCharges';
import { Sparkline } from '../Sparkline/Sparkline';
import classes from './ChargeList.module.css';

const HOUR_MS = 60 * 60 * 1000;
const SCALE_MIN_HOURS = 4;

export type ChargeListProps = {
  charges: EndedCharge[];
  now: number;
  onSelect: (start: number) => void;
};

export const ChargeList: FunctionComponent<ChargeListProps> = ({
  charges,
  now,
  onSelect,
}) => {
  const scaleHours = Math.max(
    SCALE_MIN_HOURS,
    ...charges.map((charge) =>
      Math.ceil(getChargeDuration(charge, now) / HOUR_MS),
    ),
  );
  const hasPower = charges.some(
    ({ charge }) => getChargePower(charge).length > 1,
  );

  return (
    <div className={classes.charges}>
      <div aria-hidden="true" className={classes.header}>
        <span>Started</span>
        <span>
          {hasPower ? 'Power' : 'Length'}, on a scale of {scaleHours} hours
        </span>
        <span>Duration</span>
        <span>Energy</span>
        <span>How it ended</span>
      </div>
      <ul>
        {charges.map((endedCharge) => {
          const { charge, end } = endedCharge;
          const energy = getChargeEnergy(charge);

          return (
            <li key={charge.start}>
              <button onClick={() => onSelect(charge.start)} type="button">
                <strong>
                  {formatShortDay(charge.start)}, {formatHour(charge.start)}
                </strong>
                <Sparkline
                  charge={endedCharge}
                  now={now}
                  scaleMs={scaleHours * HOUR_MS}
                />
                <span className={classes.duration}>
                  {formatDuration(getChargeDuration(endedCharge, now))}
                </span>
                <span className={classes.energy}>
                  {energy === undefined
                    ? 'Unknown'
                    : formatMetric('energy', energy)}
                </span>
                <span
                  className={classes.end}
                  data-tone={getEndTone(endedCharge)}
                >
                  {end.label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
