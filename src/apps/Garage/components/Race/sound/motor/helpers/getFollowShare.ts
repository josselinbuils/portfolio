/** Of the gap to close at each sample, to follow something in a given time. */
export function getFollowShare(time: number, sampleRate: number): number {
  return 1 - Math.exp(-1 / (time * sampleRate));
}
