import { useLayoutEffect, useState } from 'preact/hooks';

import { getBaseURL } from '@/platform/utils/getBaseURL';

import { remember } from '../utils/remember';

const HTTP_NOT_FOUND = 404;

type Answer<T> = {
  data?: T;
  error?: 'missing' | 'unavailable';
  path?: string;
};

/**
 * Asks the server for something of a site, again when the attempt changes. Asks nothing
 * without a path.
 */
export function useMinitel<T>(
  path: string | undefined,
  attempt = 0,
): Omit<Answer<T>, 'path'> {
  const [answer, setAnswer] = useState<Answer<T>>({});

  // An answer already known is there from the first frame
  useLayoutEffect(() => {
    if (path === undefined) {
      return;
    }
    const abortController = new AbortController();
    const { signal } = abortController;

    async function load() {
      const response = await fetch(`${getBaseURL()}/api/Minitel/${path}`, {
        signal,
      });

      if (!response.ok) {
        throw new Error(`No ${path}`, { cause: response.status });
      }
      return (await response.json()) as T;
    }

    setAnswer({});
    void remember(path, load)
      .then((data): Answer<T> => ({ data, path }))
      .catch((error: unknown): Answer<T> => ({
        error:
          (error as Error).cause === HTTP_NOT_FOUND ? 'missing' : 'unavailable',
        path,
      }))
      .then((newAnswer) => {
        if (!signal.aborted) {
          setAnswer(newAnswer);
        }
      });

    return () => abortController.abort();
  }, [attempt, path]);

  return answer.path === path ? answer : {};
}
