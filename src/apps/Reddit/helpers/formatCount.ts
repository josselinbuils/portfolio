const format = new Intl.NumberFormat('en', { notation: 'compact' });

/** Writes a number and what it counts, e.g. 2.8K points. */
export function formatCount(count: number, name: string): string {
  return `${format.format(count)} ${name}${count === 1 ? '' : 's'}`;
}
