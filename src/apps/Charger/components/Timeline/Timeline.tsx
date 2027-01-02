import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { type Entry } from '../../interfaces';
import { formatDay } from '../../utils/format';
import { TimelineRow } from './components/TimelineRow';
import classes from './Timeline.module.css';

const PAGE_SIZE = 200;

export type TimelineProps = { entries: Entry[] };

export const Timeline: FunctionComponent<TimelineProps> = ({ entries }) => {
  const [shownCount, setShownCount] = useState(PAGE_SIZE);
  const days = Map.groupBy(entries.slice(0, shownCount), ({ time }) =>
    formatDay(time),
  );

  return (
    <div className={classes.timeline}>
      {[...days].map(([day, dayEntries]) => (
        <section key={day}>
          <h3>{day}</h3>
          <ol>
            {dayEntries.map((entry) => (
              <TimelineRow entry={entry} key={entry.id} />
            ))}
          </ol>
        </section>
      ))}
      {entries.length > shownCount && (
        <button
          onClick={() => setShownCount(shownCount + PAGE_SIZE)}
          type="button"
        >
          Show older ones ({entries.length - shownCount})
        </button>
      )}
    </div>
  );
};
