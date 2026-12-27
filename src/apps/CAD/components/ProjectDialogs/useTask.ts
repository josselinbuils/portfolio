import { useState } from 'preact/hooks';

export type Task = {
  /** What went wrong the last time. */
  error: string | undefined;
  isRunning: boolean;
  run: (task: () => Promise<unknown>) => Promise<void>;
};

/** Asks something to the server from a dialog, which also tells the errors. */
export function useTask(): Task {
  const [error, setError] = useState<string>();
  const [isRunning, setIsRunning] = useState(false);

  async function run(task: () => Promise<unknown>): Promise<void> {
    setError(undefined);
    setIsRunning(true);

    try {
      await task();
    } catch (taskError) {
      setError(
        taskError instanceof TypeError
          ? 'The server cannot be reached.'
          : (taskError as Error).message,
      );
    }
    setIsRunning(false);
  }

  return { error, isRunning, run };
}
