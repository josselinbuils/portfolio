import { useEffect, useState } from 'preact/hooks';

import { getBaseURL } from '@/platform/utils/getBaseURL';

import { type TerminalData } from '../types/Terminal';

const HTTP_NOT_FOUND = 404;

type Answer<T> = Pick<TerminalData, 'error'> & { data?: T; path?: string };

/** Asks the server for something of Reddit, again when the attempt changes. */
export function useReddit<T>(
  path: string | undefined,
  attempt: number,
): Omit<Answer<T>, 'path'> {
  const [answer, setAnswer] = useState<Answer<T>>({});

  useEffect(() => {
    if (path === undefined) {
      return;
    }
    const abortController = new AbortController();
    const { signal } = abortController;

    async function load() {
      const response = await fetch(`${getBaseURL()}/api/Reddit/${path}`, {
        signal,
      });

      return response.ok
        ? { data: (await response.json()) as T, path }
        : {
            error:
              response.status === HTTP_NOT_FOUND
                ? ('missing' as const)
                : ('unavailable' as const),
            path,
          };
    }

    setAnswer({});
    void load()
      .catch(() => ({ error: 'unavailable' as const, path }))
      .then((newAnswer) => {
        if (!signal.aborted) {
          setAnswer(newAnswer);
        }
      });

    return () => abortController.abort();
  }, [attempt, path]);

  return answer.path === path ? answer : {};
}
