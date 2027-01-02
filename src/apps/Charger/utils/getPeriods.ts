import { type Journal, type Span } from '../interfaces';
import { SILENCE_MIN_MS } from './describeNow';

/** What the charger did for a while. Nothing tells that no car is plugged in. */
export type Period = Span & { kind: 'charging' | 'plugged' | 'silent' };

export type PeriodDay = {
  /** In hours of the clock, as the day can have 23 or 25 hours. */
  periods: { endHour: number; kind: Period['kind']; startHour: number }[];
  /** At midnight. */
  time: number;
};

const KINDS: Record<string, Period['kind'] | undefined> = {
  Charging: 'charging',
  Faulted: 'plugged',
  Finishing: 'plugged',
  Preparing: 'plugged',
  SuspendedEV: 'plugged',
  SuspendedEVSE: 'plugged',
};

/** In hours since midnight on the clock. */
export function getClockHour(time: number): number {
  const date = new Date(time);
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
}

/** The last days, the first one first, without the ones before the first message. */
export function getDays(
  periods: Period[],
  firstTime: number,
  now: number,
  count: number,
): PeriodDay[] {
  const days: PeriodDay[] = [];

  for (let index = count - 1; index >= 0; index--) {
    const start = getMidnight(now, -index);
    const end = getMidnight(now, 1 - index);

    if (end <= firstTime) {
      continue;
    }
    days.push({
      periods: periods
        .filter((period) => period.end > start && period.start < end)
        .map(({ end: periodEnd, kind, start: periodStart }) => ({
          endHour: periodEnd >= end ? 24 : getClockHour(periodEnd),
          kind,
          startHour: periodStart <= start ? 0 : getClockHour(periodStart),
        })),
      time: start,
    });
  }
  return days;
}

/** From the states, except when the charger said nothing: it may have done anything then. */
export function getPeriods(
  { silences, states }: Pick<Journal, 'silences' | 'states'>,
  lastMessageTime: number | undefined,
  now: number,
): Period[] {
  const gaps =
    lastMessageTime !== undefined && now - lastMessageTime > SILENCE_MIN_MS
      ? [...silences, { end: now, start: lastMessageTime }]
      : silences;
  let periods = states.flatMap(({ name, time }, index): Period[] => {
    const { [name]: kind } = KINDS;
    return kind
      ? [{ end: states.at(index + 1)?.time ?? now, kind, start: time }]
      : [];
  });

  for (const gap of gaps) {
    periods = periods.flatMap((period) =>
      period.end <= gap.start || period.start >= gap.end
        ? [period]
        : [
            { ...period, end: gap.start },
            { ...period, start: gap.end },
          ].filter(({ end, start }) => end > start),
    );
  }
  return [
    ...periods,
    ...gaps.map((gap): Period => ({ ...gap, kind: 'silent' })),
  ].sort((a, b) => a.start - b.start);
}

function getMidnight(time: number, dayOffset: number): number {
  const date = new Date(time);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + dayOffset,
  ).getTime();
}
