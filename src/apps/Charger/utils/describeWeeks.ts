import { type Charge } from '../interfaces';
import { formatClockHour, formatHour, formatShortDay } from './format';
import { getCutHours } from './getCutHours';

export type WeeksSummary = {
  hours?: ReturnType<typeof getCutHours>;
  text: string;
  title: string;
};

/** What the cuts have in common, only when there is something. */
export function describeWeeks(
  charges: Charge[],
  cutTimes: number[],
): WeeksSummary {
  const hours = getCutHours(cutTimes);
  const [firstCut] = cutTimes;

  if (charges.length === 0) {
    return {
      text: 'The next charges will show here, at the hours when they happen.',
      title: 'No charge in these two weeks',
    };
  }
  if (cutTimes.length === 0) {
    return {
      text: 'If one does, its hour will show here.',
      title:
        charges.length === 1
          ? 'The only charge did not cut out'
          : `None of the ${charges.length} charges cut out`,
    };
  }
  if (cutTimes.length === 1) {
    return {
      text: 'A second one is needed to tell whether the hour matters.',
      title: `One cut, on ${formatShortDay(firstCut)} at ${formatHour(firstCut)}`,
    };
  }
  return hours
    ? {
        hours,
        text: 'When the same hour comes back, look at the grid or at what runs in the house then, rather than at the car.',
        title: `${cutTimes.length === 2 ? 'Both' : `All ${cutTimes.length}`} cuts happened between ${formatClockHour(hours.startHour)} and ${formatClockHour(hours.endHour)}`,
      }
    : {
        text: 'The hour does not seem to matter. Open each of them to compare what the charger said.',
        title: `${cutTimes.length} cuts, at different hours`,
      };
}
