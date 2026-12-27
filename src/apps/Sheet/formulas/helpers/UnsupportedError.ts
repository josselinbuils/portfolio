/** Thrown when a formula needs something that is not supported, to keep its value as it was. */
export class UnsupportedError extends Error {
  static readonly instance = new UnsupportedError();
}
