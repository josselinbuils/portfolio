/** Counts in minutes even over an hour, as the displays have no room for the hours. */
export function formatDuration(seconds: number): string {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}
