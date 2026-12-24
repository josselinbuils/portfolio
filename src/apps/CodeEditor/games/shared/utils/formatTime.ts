export function formatTime(timeMs: number): string {
  return timeMs < 1 ? 'under 1 ms' : `${Math.round(timeMs)} ms`;
}
