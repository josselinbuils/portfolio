import { type FunctionKey, type TerminalAction } from '../types/Terminal';

const FUNCTION_KEYS: Partial<Record<string, FunctionKey>> = {
  '?': 'guide',
  ArrowDown: 'suite',
  ArrowLeft: 'retour',
  ArrowRight: 'suite',
  ArrowUp: 'retour',
  Backspace: 'correction',
  Delete: 'annulation',
  End: 'connexion',
  Enter: 'envoi',
  Escape: 'sommaire',
  Home: 'sommaire',
  PageDown: 'suite',
  PageUp: 'retour',
};

const LETTER_KEYS: Partial<Record<string, FunctionKey>> = {
  L: 'loupe',
  R: 'repetition',
};

/** Key of the terminal that matches a key of the computer. */
export function getKeyAction(
  event: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'key' | 'metaKey'>,
  isTypingCode: boolean,
): TerminalAction | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return undefined;
  }
  const character = event.key.toUpperCase();
  const functionKey =
    FUNCTION_KEYS[event.key] ??
    (isTypingCode ? undefined : LETTER_KEYS[character]);

  if (functionKey !== undefined) {
    return { type: functionKey };
  }
  return /^[A-Z0-9_]$/.test(character)
    ? { character, type: 'type' }
    : undefined;
}
