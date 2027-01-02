import { useEffect, useState } from 'preact/hooks';

import { request } from '@/platform/utils/request';

import { type LogAnswer, type LogRecord } from '../interfaces';

const TIMEOUT_MS = 15_000;
const UPDATE_INTERVAL_MS = 5000;

type Log = {
  /** Why the last update failed. */
  error?: string;
  lastMessageTime?: number;
  /** On the clock of the server. */
  now: number;
  /** Undefined until the first answer. */
  records?: LogRecord[];
};

/** Follows the logs of the relay, only asking for what is new. */
export function useLog(): Log {
  const [log, setLog] = useState<Log>({ now: 0 });

  useEffect(() => {
    let controller = new AbortController();
    let id = '';
    let records: LogRecord[] = [];
    let timeout: number | undefined;

    const update = async (signal: AbortSignal) => {
      try {
        const params = new URLSearchParams({
          after: String(records.length),
          id,
        });
        const response = await request(`/api/Charger/log?${params}`, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
        });
        const answer = (await response.json()) as LogAnswer;

        if (answer.id !== id) {
          ({ id, records } = answer);
        } else if (answer.records.length > 0) {
          records = [...records, ...answer.records];
        }
        const { lastMessageTime, now } = answer;
        setLog({ lastMessageTime, now, records });
      } catch (error) {
        if (!signal.aborted) {
          // What is already there can still be read
          setLog((current) => ({ ...current, error: getMessage(error) }));
        }
      }
    };

    /** Replaces the update in progress, which can be stuck when the device wakes up. */
    const follow = async () => {
      controller.abort();
      window.clearTimeout(timeout);

      if (document.hidden) {
        return;
      }
      controller = new AbortController();
      const { signal } = controller;
      await update(signal);

      if (!signal.aborted) {
        timeout = window.setTimeout(() => void follow(), UPDATE_INTERVAL_MS);
      }
    };
    const handleVisibility = () => void follow();

    document.addEventListener('visibilitychange', handleVisibility);
    void follow();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, []);

  return log;
}

function getMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'The server does not answer';
  }
  return error instanceof Error ? error.message : String(error);
}
