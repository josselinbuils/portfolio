import { type PageId, type PageInfo } from './Page';

export type DocumentInfo = {
  hasForm: boolean;
  /** The file is encrypted, and stays so when it is saved. */
  isProtected: boolean;
  /** Saving a change makes the signature invalid. */
  isSigned: boolean;
  permissions: Permissions;
  /** Empty when the file has none. */
  title: string;
};

/** Sent to the page after each command that changes something, before its result. */
export type DocumentState = {
  canRedo: boolean;
  canUndo: boolean;
  /** Something was changed since the file was opened or saved. */
  isChanged: boolean;
  /** In the order of the document. */
  pages: PageInfo[];
  /** Number of steps made since the file was opened, without the ones that are undone. */
  stepCount: number;
};

export type OpenResult =
  | { info: DocumentInfo; type: 'open' }
  /** The file asks for a password, or for another one if one was given. */
  | { type: 'locked' };

/** What the author of the file allows. Everything, with the owner password. */
export type Permissions = {
  /** Notes, highlights, drawings and signatures. */
  canAnnotate: boolean;
  /** Add, move, turn and delete pages. */
  canAssemble: boolean;
  canCopy: boolean;
  canEdit: boolean;
  canFillForms: boolean;
  canPrint: boolean;
};

export type SaveResult = {
  /** Pages that do not look the same in the file as on screen: to tell before writing over the original. */
  differentPages: PageId[];
  file: Blob;
  /** Some of the texts out of sight, such as the names of places, that still repeat what was redacted: to tell before the file is given away. */
  leftTexts: string[];
};

/**
 * Changes made with the same number are undone together: a drag, or what is
 * typed in a field until it loses the focus.
 */
export type StepId = number;
