import { type ClientCursor } from './ClientCursor';
import { type EditableState } from './EditableState';

export type ClientState = EditableState & {
  cursorColor: string;
  cursors: ClientCursor[];
  id: number;
  isConnected: boolean;
  /** Code that the server will have once it accepts the last update. */
  sentCode: string | undefined;
  /** `code` without the changes that the server has not accepted yet. */
  serverCode: string;
};
