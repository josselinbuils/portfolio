const format = new Intl.NumberFormat('en', { notation: 'compact' });

/** Writes a number and what it counts if it is given, e.g. 2.8K points. */
export function formatCount(
  count: number,
  name?: string,
  plural = `${name}s`,
): string {
  const number = format.format(count);

  return name ? `${number} ${count === 1 ? name : plural}` : number;
}
