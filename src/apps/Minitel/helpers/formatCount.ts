const format = new Intl.NumberFormat('en', { notation: 'compact' });

/** Writes a number and what it counts if it is given, e.g. 2.8K points. */
export function formatCount(count: number, name?: string): string {
  const number = format.format(count);

  return name ? `${number} ${name}${count === 1 ? '' : 's'}` : number;
}
