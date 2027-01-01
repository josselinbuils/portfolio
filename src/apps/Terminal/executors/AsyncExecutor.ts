import { type FunctionComponent } from 'preact';

import { type Executor, type ExecutorProps } from './Executor';

export type AsyncExecutor = FunctionComponent<
  AsyncExecutorProps & ExecutorProps
> & {
  async: boolean;
  getSuggestions?: () => string[];
};

type AsyncExecutorProps = {
  alive: boolean;
  /** Asks for a password, which stays hidden. */
  onQueryUser: (query: string, callback: (password: string) => void) => void;
  onRelease: () => void;
  userInput: string | undefined;
};

export function isAsyncExecutor(
  executor: AsyncExecutor | Executor,
): executor is AsyncExecutor {
  return (executor as AsyncExecutor).async;
}
