/** Runs the tasks one after the other. */
export function createQueue(): <Result>(
  task: () => Promise<Result>,
) => Promise<Result> {
  let lastTask: Promise<unknown> = Promise.resolve();

  return (task) => {
    const result = lastTask.then(task);
    // A task that fails does not stop the next ones
    lastTask = result.catch(() => undefined);
    return result;
  };
}
