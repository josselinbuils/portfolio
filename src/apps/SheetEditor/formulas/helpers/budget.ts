import { UnsupportedError } from './UnsupportedError';

/** Time that a formula can take, then all the ones that are calculated together. */
const FORMULA_MS = 1000;
const CALCULATION_MS = 5000;
/** The time is only read once per number of steps, as this is slow too. */
const STEPS = 100_000;

let endMs = Number.POSITIVE_INFINITY;
let remainingMs = CALCULATION_MS;
let stepCount = 0;

/** Gives their whole time back to the next formulas. */
export function resetBudget(): void {
  remainingMs = CALCULATION_MS;
}

/** Runs a formula, which stops once it takes too long, so that no file can freeze the page. */
export function runWithBudget<T>(run: () => T): T {
  const startMs = performance.now();
  endMs = startMs + Math.min(FORMULA_MS, remainingMs);
  stepCount = 0;

  try {
    return run();
  } finally {
    remainingMs = Math.max(remainingMs - (performance.now() - startMs), 0);
  }
}

/**
 * Counts what the formula being calculated does.
 * @throws when it takes too long.
 */
export function spend(steps: number): void {
  stepCount += steps;

  if (stepCount >= STEPS) {
    stepCount = 0;

    if (performance.now() > endMs) {
      throw UnsupportedError.instance;
    }
  }
}
