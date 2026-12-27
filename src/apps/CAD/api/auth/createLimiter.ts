export type Limiter = {
  /** Lets a client start again from zero. */
  forget: (client: string) => void;
  /** Counts an attempt. Returns how long to wait when there were too many of them, 0 otherwise. */
  take: (client: string) => number;
};

export type LimiterOptions = {
  max: number;
  /** For all the clients together, as one can pretend to be many. */
  maxTotal: number;
  windowMs: number;
};

export function createLimiter({
  max,
  maxTotal,
  windowMs,
}: LimiterOptions): Limiter {
  let attempts: { client: string; time: number }[] = [];

  return {
    forget: (client) => {
      attempts = attempts.filter((attempt) => attempt.client !== client);
    },
    take: (client) => {
      const now = Date.now();
      attempts = attempts.filter(({ time }) => now - time < windowMs);
      const ownAttempts = attempts.filter(
        (attempt) => attempt.client === client,
      );
      // The refused ones are not kept, so that the list stays short
      const oldest =
        ownAttempts.length >= max
          ? ownAttempts[0]
          : attempts.length >= maxTotal
            ? attempts[0]
            : undefined;

      if (oldest) {
        return oldest.time + windowMs - now;
      }
      attempts.push({ client, time: now });
      return 0;
    },
  };
}
