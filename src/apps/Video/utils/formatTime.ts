/** Such as `1:05`. */
export function formatSeconds(time: number): string {
  const seconds = Math.floor(time);

  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Such as `1:05.3`. */
export function formatTime(time: number): string {
  // Otherwise 0.3 would be shown as 0.2
  const tenths = Math.floor(time * 10 + 1e-6);

  return `${formatSeconds(tenths / 10)}.${tenths % 10}`;
}
