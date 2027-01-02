import { type FunctionComponent } from 'preact';

import { type Charge } from '../../interfaces';
import { describeStop } from '../../utils/descriptions';
import {
  formatDuration,
  formatHour,
  formatMetric,
  formatShortDay,
} from '../../utils/format';
import { getChargeEnergy } from '../../utils/getChargeEnergy';
import { LevelIcon } from '../LevelIcon/LevelIcon';
import classes from './ChargeList.module.css';

export type ChargeListProps = {
  charges: Charge[];
  now: number;
  onSelect: (charge: Charge | undefined) => void;
  selectedCharge?: Charge;
};

export const ChargeList: FunctionComponent<ChargeListProps> = ({
  charges,
  now,
  onSelect,
  selectedCharge,
}) => (
  <section className={classes.charges}>
    <h3>Charges</h3>
    {charges.length > 0 ? (
      <ul>
        {charges.map((charge) => {
          const { end, id, start } = charge;
          const energy = getChargeEnergy(charge);
          const { label, level } = describeEnd(charge);
          const isSelected = charge === selectedCharge;

          return (
            <li key={id}>
              <button
                aria-pressed={isSelected}
                onClick={() => onSelect(isSelected ? undefined : charge)}
                type="button"
              >
                <strong>
                  {formatShortDay(start)}, {formatHour(start)}
                </strong>
                <span>
                  {formatDuration((end ?? now) - start)}
                  {energy !== undefined &&
                    `, ${formatMetric('energy', energy)}`}
                </span>
                <span className={classes.end}>
                  <LevelIcon level={level} /> {label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    ) : (
      <p>None in the last 30 days. The next one shows here as it starts.</p>
    )}
  </section>
);

function describeEnd({ reason, status }: Charge) {
  switch (status) {
    case 'lost':
      return { label: 'End never told', level: 'warning' as const };
    case 'running':
      return { label: 'In progress', level: 'info' as const };
    case 'stopped':
      return describeStop(reason);
  }
}
