const DAY_MS = 24 * 60 * 60 * 1000;

/** The time is always there for the last two days. */
export function formatDate(date: string, hasTime = false): string {
  const day = new Date(date);
  const now = new Date();
  const time = day.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (day.toDateString() === now.toDateString()) {
    return `Today, ${time}`;
  }
  // From noon, as the days when the clocks change do not last 24 hours
  if (
    day.toDateString() ===
    new Date(new Date(now).setHours(12) - DAY_MS).toDateString()
  ) {
    return `Yesterday, ${time}`;
  }
  const formattedDay = day.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(day.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  });
  return hasTime ? `${formattedDay}, ${time}` : formattedDay;
}
