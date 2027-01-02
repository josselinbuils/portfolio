/** Of the gap to close at each sample, given in figures for 48 kHz. */
export function getShare(share: number, sampleRate: number): number {
  return 1 - (1 - share) ** (48_000 / sampleRate);
}
