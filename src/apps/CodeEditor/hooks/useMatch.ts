import { useEffect, useState } from 'preact/hooks';

import { cancelable } from '@/platform/utils/cancelable';

import { createMatch, type Match } from '../games/shared/utils/createMatch';
import { type EditorFile } from '../interfaces/EditorFile';
import { type Sandbox } from '../utils/sandbox/Sandbox';

/** @returns The match of a game file, kept while other files are displayed. */
export function useMatch(
  { loadGame, name }: EditorFile,
  sandbox: Sandbox,
): Match | undefined {
  const [matches, setMatches] = useState<Record<string, Match | undefined>>({});
  const isLoaded = matches[name] !== undefined;

  useEffect(() => {
    if (loadGame === undefined || isLoaded) {
      return;
    }
    const [gamePromise, cancel] = cancelable(loadGame());

    void gamePromise.then((definition) =>
      setMatches((currentMatches) => ({
        ...currentMatches,
        [name]: createMatch(definition, sandbox),
      })),
    );
    return cancel;
  }, [isLoaded, loadGame, name, sandbox]);

  return matches[name];
}
