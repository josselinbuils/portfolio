import { describeError, describeValue } from '../../../utils/describeLog';
import { type SandboxLog } from '../../../utils/sandbox/interfaces';

/** Sends the logs of the page to the console of the editor. */
export function decorateConsole(onLog: (log: SandboxLog) => void): () => void {
  const originalConsoleError = console.error.bind(console.error);
  const originalConsoleLog = console.log.bind(console.log);

  console.error = (...values: unknown[]) => {
    originalConsoleError(...values);
    onLog({ message: describeError(...values), type: 'error' });
  };

  console.log = (...values: unknown[]) => {
    originalConsoleLog(...values);
    onLog({ type: 'log', values: values.map((value) => describeValue(value)) });
  };

  return () => {
    console.error = originalConsoleError;
    console.log = originalConsoleLog;
  };
}
