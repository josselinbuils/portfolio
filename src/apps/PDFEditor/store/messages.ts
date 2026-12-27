import { type Permissions } from '../types/Document';
import { type PDFApp } from './PDFApp';

/** The answer that was chosen, if any. */
export async function ask(
  { setState }: Pick<PDFApp, 'setState'>,
  text: string,
  answers: string[],
  isPassword = false,
): Promise<string | undefined> {
  const { promise, resolve } = Promise.withResolvers<string | undefined>();

  setState({
    confirmation: {
      answers,
      isPassword,
      onAnswer: (answer) => {
        setState({ confirmation: undefined });
        resolve(answer);
      },
      text,
    },
  });
  return promise;
}

/** Runs an action, and tells why in the status bar when it cannot be done. */
export async function attempt<Result>(
  app: PDFApp,
  action: () => Promise<Result>,
): Promise<Result | undefined> {
  try {
    return await action();
  } catch (error) {
    // The visitor has closed the window where a file is chosen
    if ((error as Error).name !== 'AbortError') {
      showError(app, error);
    }
    return undefined;
  }
}

export function checkPermission(
  { getState }: PDFApp,
  permission: keyof Permissions,
): void {
  if (getState().info?.permissions[permission] === false) {
    throw new Error('The author of this file does not allow it.');
  }
}

export function showError({ setState }: PDFApp, error: unknown): void {
  setState({
    message: {
      isError: true,
      text: error instanceof Error ? error.message : String(error),
    },
  });
}

export function showMessage({ setState }: PDFApp, text: string): void {
  setState({ message: { isError: false, text } });
}
