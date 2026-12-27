export function getMedian(values: number[]): number | undefined {
  return values.toSorted((a, b) => a - b).at(Math.floor(values.length / 2));
}
