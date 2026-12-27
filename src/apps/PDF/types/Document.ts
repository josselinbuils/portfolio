import { type Box } from './Geometry';
import { type PageId, type PageInfo } from './Page';

/** A lighter copy of the document. */
export type CompressedFile = Pick<SaveResult, 'differentPages' | 'file'> & {
  /** Of the picture that has lost the most, if there is one. */
  place?: { box: Box; pageId: PageId };
};

/** What the document has that can be made lighter, or taken out. */
export type CompressionExtras = {
  hasAttachments: boolean;
  hasMetadata: boolean;
  hasPictures: boolean;
};

export type CompressionSettings = {
  areAttachmentsRemoved: boolean;
  /** Of the pictures, at the largest size at which they are shown. */
  dpi: number;
  isMetadataRemoved: boolean;
  /** Of the pictures, from 0 to 1. */
  quality: number;
};

/** Part of the pictures that are done, once it is known, then the file. */
export type CompressionStep = { progress?: number; result?: CompressedFile };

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
