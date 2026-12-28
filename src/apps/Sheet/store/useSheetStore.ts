import { create } from 'zustand/react';

import { createHistory, type History } from '@/apps/shared/utils/history';

import { type OpenedFile } from '../types/OpenedFile';
import {
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { calculate } from './calculator';
import { loadInitialDocuments } from './helpers/loadInitialDocuments';

export type Clipboard = {
  isCut: boolean;
  range: Range;
  /** With the values that its cells had. */
  sheet: Sheet;
  /** To know whether the clipboard of the system still has the same content. */
  text: string;
  /** As it was, for its styles. */
  workbook: Workbook;
};

/** What is being typed in a cell. */
export type Editing = {
  /** The arrows move the caret instead of leaving the cell. */
  areArrowsFree: boolean;
  /** Where the caret goes when the app changes the text. */
  caret?: number;
  initialText: string;
  /** Reference picked with the mouse or the arrows, which the next one replaces in the text. */
  pick?: Pick;
  position: Position;
  sheetId: string;
  text: string;
};

export type ObjectSelection = {
  id: string;
  /** Whether the grid has to scroll to it. */
  mustShow: boolean;
  /** The one of the cells at that time: the object is no longer selected once they are. */
  selection: Selection;
  sheetId: string;
};

export type PanelName = 'chart' | 'list' | 'pivot' | 'rules';

export type Pick = {
  anchor: Position;
  end: number;
  /** Corner that moves. */
  focus: Position;
  start: number;
};

/** How far a printing is. */
export type Printing = { page: number; pageCount: number; stop: () => void };

export type Selection = {
  /** Cell that receives what is typed, always inside the last range. */
  active: Position;
  /** Column where the Enter key goes back after some Tab ones. */
  entryColumn?: number;
  /** Corner of the last range that moves when it is extended. */
  focus: Position;
  ranges: readonly Range[];
};

export type SheetDocument = {
  file: OpenedFile;
  /** To save in the same file. */
  handle?: FileSystemFileHandle;
  /** Where it comes from. */
  link?: string;
  name: string;
  /** Where the last change was made. */
  place?: { selection: Selection; sheetId: string };
  /** Between the cells, for a text file. */
  separator?: string;
  workbook: Workbook;
};

export type SheetState = {
  clipboard?: Clipboard;
  editing?: Editing;
  /** Has the previous documents too, so that opening one can be undone. */
  history: History<SheetDocument>;
  isBusy: boolean;
  message?: string;
  /** What is set beside the cells. */
  panel?: PanelName;
  printing?: Printing;
  /** Last content opened or saved. */
  savedWorkbook?: Workbook;
  selectedObject?: ObjectSelection;
  /** By sheet. */
  selections: ReadonlyMap<string, Selection>;
  /** Sheet shown. */
  sheetId: string;
  /** By sheet, only the ones that were changed. */
  zooms: ReadonlyMap<string, number>;
};

const initialDocuments = await loadInitialDocuments();
const { document: initialDocument, isSaved } =
  initialDocuments[initialDocuments.length - 1];

calculate(initialDocument);

export const useSheetStore = create<SheetState>(() => ({
  history: {
    ...createHistory(initialDocument),
    past: initialDocuments.slice(0, -1).map(({ document }) => document),
  },
  isBusy: false,
  savedWorkbook: isSaved ? initialDocument.workbook : undefined,
  selections: new Map(),
  sheetId: getFirstSheetId(initialDocument.workbook),
  zooms: new Map(),
}));

export function getFirstSheetId({ sheets }: Workbook): string {
  return (sheets.find(({ isHidden }) => !isHidden) ?? sheets[0]).id;
}
