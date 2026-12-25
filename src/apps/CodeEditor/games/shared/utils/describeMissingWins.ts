export function describeMissingWins(count: number): string | undefined {
  if (count > 0) {
    return count === 1 ? 'One win short' : `${count} wins short`;
  }
}
