import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

export function formatSince(createdUtc: number): string {
  return dayjs(createdUtc * 1000).fromNow();
}
