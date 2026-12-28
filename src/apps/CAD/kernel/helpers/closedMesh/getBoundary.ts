/** Indices of points, in the direction of the edge or around the triangle. */
export type Segment = [from: number, to: number];
export type Triangle = [number, number, number];

const MAX_POINTS = 2 ** 26;

/** Leaves out the segments that are followed as many times each way. */
export function getBoundary(segments: Iterable<Segment>): Segment[] {
  const uses = new Map<number, number>();

  for (const [from, to] of segments) {
    if (from !== to) {
      const key = Math.min(from, to) * MAX_POINTS + Math.max(from, to);
      uses.set(key, (uses.get(key) ?? 0) + Math.sign(to - from));
    }
  }
  return [...uses].flatMap(([key, count]) => {
    const ends: Segment = [Math.floor(key / MAX_POINTS), key % MAX_POINTS];

    return Array.from({ length: Math.abs(count) }, () =>
      count > 0 ? ends : reverse(ends),
    );
  });
}

export function* getSides(triangles: Triangle[]): Generator<Segment> {
  for (const [a, b, c] of triangles) {
    yield [a, b];
    yield [b, c];
    yield [c, a];
  }
}

export function reverse([from, to]: Segment): Segment {
  return [to, from];
}
