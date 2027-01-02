import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { describeWeeks } from '../../utils/describeWeeks';
import {
  formatClockHour,
  formatHour,
  formatShortDay,
} from '../../utils/format';
import {
  getClockHour,
  type Period,
  type PeriodDay,
} from '../../utils/getPeriods';
import { type EndedCharge } from '../../utils/summariseCharges';
import classes from './Weeks.module.css';

const HOURS = [0, 3, 6, 9, 12, 15, 18, 21, 24];
const KINDS: Record<Period['kind'], string> = {
  charging: 'Charging',
  plugged: 'Plugged in, not charging',
  silent: 'No news from the charger',
};
const KIND_KEYS = Object.keys(KINDS) as Period['kind'][];

export type WeeksProps = {
  charges: EndedCharge[];
  /** The first one first. */
  days: PeriodDay[];
  /** When the log starts, if it is after the first day that could show. */
  logStart?: number;
  onSelect: (start: number) => void;
};

/** One line for each day, to see whether the cuts share an hour. */
export const Weeks: FunctionComponent<WeeksProps> = ({
  charges,
  days,
  logStart,
  onSelect,
}) => {
  const firstTime = days.at(0)?.time ?? Infinity;
  const shownCharges = charges.filter(
    ({ charge: { end = Infinity } }) => end >= firstTime,
  );
  const cuts = shownCharges
    .flatMap(({ charge: { start }, end: { isCut, label, time } }) =>
      isCut && time !== undefined ? [{ label, start, time }] : [],
    )
    .sort((a, b) => a.time - b.time);
  const { hours, text, title } = describeWeeks(
    shownCharges.map(({ charge }) => charge),
    cuts.map(({ time }) => time),
  );

  return (
    <section className={classes.weeks}>
      <header>
        <h1>{title}</h1>
        <p>
          {text}
          {logStart !== undefined &&
            ` The log starts on ${formatShortDay(logStart)} at ${formatHour(logStart)}.`}
        </p>
      </header>
      <ul aria-label="Legend" className={classes.legend}>
        {KIND_KEYS.map((kind) => (
          <li key={kind}>
            <span className={cn(classes.key, classes[kind])} />
            {KINDS[kind]}
          </li>
        ))}
        <li>
          <span className={classes.cut} />
          Cut out
        </li>
      </ul>
      <div className={classes.chart}>
        <div aria-hidden="true" className={classes.hours}>
          {HOURS.map((hour) => (
            <span key={hour} style={{ left: toPercent(hour) }}>
              {formatClockHour(hour)}
            </span>
          ))}
        </div>
        <ol>
          {days.map(({ periods, time }) => (
            <li key={time}>
              <span className={classes.day}>{formatShortDay(time)}</span>
              <div className={classes.track}>
                {hours &&
                  (hours.startHour < hours.endHour
                    ? [[hours.startHour, hours.endHour]]
                    : [
                        [0, hours.endHour],
                        [hours.startHour, 24],
                      ]
                  ).map(([start, end]) => (
                    <span
                      className={classes.common}
                      key={start}
                      style={{
                        left: toPercent(start),
                        width: toPercent(end - start),
                      }}
                    />
                  ))}
                {periods.map(({ endHour, kind, startHour }) => {
                  const label = `${KINDS[kind]}, from ${formatClockHour(startHour)} to ${formatClockHour(endHour)}`;
                  return (
                    <span
                      aria-label={label}
                      className={cn(classes.period, classes[kind])}
                      key={`${kind} ${startHour}`}
                      role="img"
                      style={{
                        left: toPercent(startHour),
                        width: toPercent(endHour - startHour),
                      }}
                      title={label}
                    />
                  );
                })}
                {cuts
                  .filter(
                    (cut) => formatShortDay(cut.time) === formatShortDay(time),
                  )
                  .map((cut) => {
                    const label = `${cut.label}, at ${formatHour(cut.time)}`;
                    return (
                      <button
                        aria-label={label}
                        key={cut.time}
                        onClick={() => onSelect(cut.start)}
                        style={{ left: toPercent(getClockHour(cut.time)) }}
                        title={label}
                        type="button"
                      >
                        <span className={classes.cut} />
                      </button>
                    );
                  })}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

function toPercent(hours: number): string {
  return `${(hours / 24) * 100}%`;
}
