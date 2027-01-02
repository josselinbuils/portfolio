import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { type Entry, type Kind } from '../../interfaces';
import { type Filters } from '../../utils/filterEntries';
import { formatHour, formatMetric, formatShortDay } from '../../utils/format';
import { getChargeEnergy } from '../../utils/getChargeEnergy';
import { groupEntries } from '../../utils/groupEntries';
import { type EndedCharge, getEndTone } from '../../utils/summariseCharges';
import { Pill } from '../Pill/Pill';
import { LogRow } from './components/LogRow';
import { LogToolbar } from './components/LogToolbar';
import classes from './Log.module.css';

const PAGE_SIZE = 200;

export type LogProps = {
  charges: EndedCharge[];
  /** How many entries there are of each kind. */
  counts: Partial<Record<Kind, number>>;
  /** The filtered ones, the last one first. */
  entries: Entry[];
  filters: Filters;
  onChange: (changes: Partial<Filters>) => void;
  onDownload: () => void;
};

export const Log: FunctionComponent<LogProps> = ({
  charges,
  counts,
  entries,
  filters,
  onChange,
  onDownload,
}) => {
  const [shownCount, setShownCount] = useState(PAGE_SIZE);
  const groups = groupEntries(
    entries.slice(0, shownCount),
    charges.map(({ charge }) => charge),
  );

  return (
    <section className={classes.log}>
      <h1>Log</h1>
      <LogToolbar
        counts={counts}
        filters={filters}
        onChange={onChange}
        onDownload={entries.length > 0 ? onDownload : undefined}
      />
      {groups.map(({ charge, rows }) => {
        const endedCharge = charges.find((other) => other.charge === charge);
        const [[{ time }]] = rows;
        const energy = charge && getChargeEnergy(charge);

        return (
          // Not from what comes last, which would close the messages that are open
          <section
            key={
              charge?.id ??
              `${formatShortDay(time)} ${charges.find((other) => other.charge.start < time)?.charge.id}`
            }
          >
            <header>
              <h2>
                {charge
                  ? `Charge of ${formatShortDay(charge.start)}, ${formatHour(charge.start)}`
                  : formatShortDay(time)}
              </h2>
              <span data-tone={endedCharge ? getEndTone(endedCharge) : 'muted'}>
                {endedCharge ? endedCharge.end.label : 'No charge'}
                {energy !== undefined && `, ${formatMetric('energy', energy)}`}
              </span>
            </header>
            <ol>
              {rows.map((row) => (
                // The first one of the row stays the same when the charger repeats itself
                <LogRow entries={row} key={row[row.length - 1].id} />
              ))}
            </ol>
          </section>
        );
      })}
      {entries.length === 0 && (
        <p className={classes.empty}>
          Nothing matches. Try a longer period or fewer filters.
        </p>
      )}
      {entries.length > shownCount && (
        <div className={classes.more}>
          <Pill onClick={() => setShownCount(shownCount + PAGE_SIZE)}>
            Show older ones ({entries.length - shownCount})
          </Pill>
        </div>
      )}
    </section>
  );
};
