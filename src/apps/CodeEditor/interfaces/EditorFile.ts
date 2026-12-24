import { type GameDefinition } from '../games/shared/interfaces';
import { type SupportedLanguage } from './SupportedLanguage';

export type EditorFile = {
  content: string;
  language: SupportedLanguage;
  /** Loads the game played by the code of this file. */
  loadGame?: () => Promise<GameDefinition>;
  name: string;
  shared: boolean;
};
