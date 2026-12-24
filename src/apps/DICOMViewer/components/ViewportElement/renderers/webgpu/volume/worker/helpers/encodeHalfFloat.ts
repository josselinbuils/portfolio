/** Bits of an integer once stored on 16 bits as a float. */
export function encodeHalfFloat(value: number): number {
  if (value === 0) {
    return 0;
  }
  const sign = value < 0 ? 2 ** 15 : 0;
  const exponent = Math.floor(Math.log2(Math.abs(value)));
  const fraction = Math.abs(value) / 2 ** exponent - 1;

  return sign + (exponent + 15) * 2 ** 10 + Math.round(fraction * 2 ** 10);
}
