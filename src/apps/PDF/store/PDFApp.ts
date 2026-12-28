import { createContext } from 'preact';
import { use } from 'preact/compat';
import { useStore } from 'zustand/react';
import { createStore, type StoreApi } from 'zustand/vanilla';

import {
  createEngineClient,
  type EngineClient,
} from '../engine/core/createEngineClient';
import { type Annotation, type AnnotationId } from '../types/Annotation';
import {
  type DocumentInfo,
  type DocumentState,
  type StepId,
} from '../types/Document';
import {
  type FormField,
  type NewField,
  type WidgetId,
} from '../types/FormField';
import { type Box, type Frame, type Point } from '../types/Geometry';
import { type PageLink } from '../types/Outline';
import { type PageId, type PageInfo } from '../types/Page';
import { type ObjectId, type PageObject } from '../types/PageObject';
import {
  type TextEdit,
  type TextLine,
  type TextMatch,
  type TextStyle,
} from '../types/Text';
import { createStepId } from './createStepId';
import { turnRedactions } from './helpers/turnRedactions';
import { type TypingHistory } from './helpers/TypingHistory';
import { ask } from './messages';

/** The file to compress, with the changes that are not saved. */
export type CompressionSource = { file: Blob; password?: string };

export type Confirmation = {
  /** The last one is the main one. */
  answers: string[];
  /** The answer is then the password that is typed. */
  isPassword: boolean;
  onAnswer: (answer: string | undefined) => void;
  text: string;
};

export type DrawingTool = 'ink' | ShapeTool;

export type MarkTool = 'highlight' | 'strikeout' | 'underline';

export type Move = {
  /** The move is over, the page only has to be read again. */
  isOver: boolean;
  pageId: PageId;
  to: Frame;
};

export type OpenedFile = {
  /** To save in the same file, where the browser can do it. */
  handle?: FileSystemFileHandle;
  name: string;
};

export type PageContent = {
  annotations: Annotation[];
  fields: FormField[];
  lines: TextLine[];
  links: PageLink[];
  objects: PageObject[];
  /** The one of the page when it was read. */
  version: number;
};

export type PanelTab = 'notes' | 'outline' | 'pages';

/** One for each window. */
export type PDFApp = Omit<EngineClient, 'stop'> &
  Pick<StoreApi<PDFState>, 'getState' | 'setState' | 'subscribe'> & {
    close: () => void;
    /** What is being typed in a field of the form. */
    fieldTyping: {
      /** Unless the engine has it all. */
      send?: () => Promise<void>;
      stepId?: StepId;
      timeout?: ReturnType<typeof setTimeout>;
    };
    /** Cancels what the pointer is doing, once it has moved. */
    gesture: { current: (() => void) | undefined };
    /** Start of the ids in the page. */
    htmlId: string;
    searchField: { current: HTMLInputElement | null };
    store: StoreApi<PDFState>;
    /** Receives the keys of the text selected or being edited, so that input methods work. */
    typingField: { current: HTMLTextAreaElement | null };
    /** Set until the engine has the text to edit. The keys wait in the field. */
    typingStart: { current: object | undefined };
    viewer: { current: null | ViewerHandle };
  };

export type PDFState = DocumentState & {
  /** In pixels, what the sheet of a phone covers of the pages. */
  bottomInset: number;
  /** Set while the dialog that compresses is open. */
  compression?: CompressionSource;
  confirmation?: Confirmation;
  /** Of the pages that are on screen. */
  contents: Record<PageId, PageContent | undefined>;
  /** In the list of pages, the one that fills most of the window. */
  currentIndex: number;
  file: OpenedFile;
  /** The pages follow the width of the window up to this scale, unless the zoom was changed. */
  fitScaleMax?: number;
  /** The user was told how to change what is on the page. */
  hasEdited: boolean;
  /** The user chose the one of the texts that are added, otherwise it is the one of the page. */
  hasTextStyle: boolean;
  /** About what is under the pointer, such as the address of a link. */
  hint?: string;
  info?: DocumentInfo;
  isAboutOpen: boolean;
  isSigning: boolean;
  /** Whether the paragraphs are cut in lines again while they are typed. */
  isWrapping: boolean;
  lockedFile?: OpenedFile & { content: File; isWrong: boolean };
  /** The address can be opened from there. */
  message?: { isError: boolean; text: string; url?: string };
  move?: Move;
  /** Changes when another file is opened. */
  openId: number;
  /** The annotation whose text is shown while reading. */
  openNote?: { id: AnnotationId; pageId: PageId };
  panel?: PanelTab;
  /** The one of the bar that is open. */
  popover?: PopoverName;
  /** Set while the text of scanned pages is read. Taking it off stops it. */
  recognition?: Recognition;
  redactions: Redaction[];
  /** Pixels per point. */
  scale: number;
  scrollRequest?: ScrollRequest;
  search?: Search;
  selection?: Selection;
  /** The last one, to use it again. */
  signature?: Blob;
  /** The document is shown when it is `open`. */
  status: 'empty' | 'loading' | 'locked' | 'open';
  styles: {
    drawing: {
      color: string;
      fillColor?: string;
      lineWidth: number;
      opacity: number;
    };
    /** The last ones that were added. */
    field: Pick<NewField, 'group' | 'type'>;
    /** The last one that was chosen. */
    mark: MarkTool;
    marks: Record<MarkTool, string>;
    note: string;
    /** The last one that was chosen. */
    shape?: ShapeTool;
    text: TextStyle;
  };
  textLook?: TextLook;
  tool: Tool;
  typing?: TextTyping;
};

/** `look` is for the drawings and the marks, and `more` for all that is not a style. */
export type PopoverName = 'highlight' | 'look' | 'more' | 'text';

export type Recognition = {
  label: string;
  /** Part that is done, unless it is not known. */
  progress?: number;
  stop: () => void;
};

export type Redaction = {
  box: Box;
  id: number;
  pageId: PageId;
  /** The one of the document when the area was marked. */
  stepCount: number;
  /** The same for the areas marked at once. */
  stepId: StepId;
};

export type Selection =
  | { ids: AnnotationId[]; pageId: PageId; type: 'annotations' }
  | { ids: ObjectId[]; pageId: PageId; type: 'objects' }
  | { ids: WidgetId[]; pageId: PageId; type: 'fields' };

export type ShapeTool = 'arrow' | 'ellipse' | 'line' | 'rectangle';

/** What the text selected with one click looks like, or why it cannot be typed again. */
export type TextLook =
  Pick<TextEdit, 'canBreak' | 'fontName' | 'style'> | { error: string };

export type TextTyping = {
  edit: TextEdit;
  /** Number of characters before the caret, `start` being the other end of what is selected. */
  end: number;
  hasChanged: boolean;
  history: TypingHistory;
  isNew: boolean;
  pageId: PageId;
  start: number;
};

/**
 * `read` leaves the page as it is, but for its form. `field` adds and arranges
 * the fields that `select` fills in, and `redact` marks what `applyRedactions`
 * removes.
 */
export type Tool =
  | 'field'
  | 'note'
  | 'read'
  | 'redact'
  | 'select'
  | 'text'
  | DrawingTool
  | MarkTool;

/** To go to a height of a page, or to show a part of it if it is not on screen. Each request is another object. */
type ScrollRequest = {
  box?: Box;
  /** Does nothing if a part of the page is on screen. */
  isOnlyIfHidden?: boolean;
  pageId: PageId;
  y?: number;
};

type Search = {
  activeIndex: number;
  isOver: boolean;
  matches: TextMatch[];
  query: string;
};

type ViewerHandle = {
  element: HTMLElement;
  /** Shows the whole of the current page. */
  fitPage: () => void;
  /** Takes the focus back from the fields, for the text being edited if there is one. */
  focus: () => void;
  /** The part of the current page that is on screen. */
  getVisibleArea: () => undefined | { box: Box; pageId: PageId };
  /** By a number of times the height of the window. */
  scrollPage: (count: number) => void;
  /** `point` is on screen, and stays at the same place. The middle by default. */
  setScale: (scale: number, point?: Point) => void;
};

/** Pixels per point, when a page has its real size on screen. */
export const REAL_SCALE = 96 / 72;

/** Of a file that was just opened. */
export const NEW_DOCUMENT = {
  bottomInset: 0,
  contents: {},
  currentIndex: 0,
  hasTextStyle: false,
  hint: undefined,
  lockedFile: undefined,
  message: undefined,
  move: undefined,
  openNote: undefined,
  popover: undefined,
  recognition: undefined,
  redactions: [],
  scrollRequest: undefined,
  search: undefined,
  selection: undefined,
  textLook: undefined,
  tool: 'read',
  typing: undefined,
} satisfies Partial<PDFState>;

const STOP_ENGINE = 'Stop it';

export const PDFAppContext = createContext<PDFApp | undefined>(undefined);
PDFAppContext.displayName = 'PDFAppContext';

export function createPDFApp(): PDFApp {
  const store = createStore<PDFState>(() => ({
    ...NEW_DOCUMENT,
    canRedo: false,
    canUndo: false,
    file: { name: '' },
    fitScaleMax: REAL_SCALE,
    hasEdited: false,
    isAboutOpen: false,
    isChanged: false,
    isSigning: false,
    isWrapping: true,
    openId: 0,
    pages: [],
    panel: 'pages',
    scale: 1,
    status: 'empty',
    stepCount: 0,
    styles: {
      drawing: { color: '#c8372d', lineWidth: 3, opacity: 1 },
      field: { type: 'text' },
      mark: 'highlight',
      marks: {
        highlight: '#ffe066',
        strikeout: '#c8372d',
        underline: '#1a66cc',
      },
      note: '#ffe066',
      text: {
        color: '#000000',
        font: 'sans',
        isBold: false,
        isItalic: false,
        size: 12,
      },
    },
  }));
  const { getState, setState, subscribe } = store;
  const { stop, ...client } = createEngineClient({
    onBlocked: (giveUp) => {
      if (!getState().confirmation) {
        void ask(
          store,
          'The PDF engine has not answered for a while. Stopping it loses the changes that are not saved.',
          ['Wait', STOP_ENGINE],
        ).then((answer) => answer === STOP_ENGINE && giveUp());
      }
    },
    onCrash: (text) =>
      setState({
        ...NEW_DOCUMENT,
        isChanged: false,
        message: { isError: true, text },
        pages: [],
        status: 'empty',
      }),
    onStateChange: (state) =>
      setState(({ pages, redactions }) => ({
        ...state,
        pages: keepPages(pages, state.pages),
        redactions: turnRedactions(redactions, pages, state.pages),
      })),
  });

  return {
    ...client,
    close: () => {
      setState({ recognition: undefined, status: 'empty' });
      stop();
    },
    fieldTyping: {},
    gesture: { current: undefined },
    getState,
    htmlId: `pdf-editor-${createStepId()}`,
    searchField: { current: null },
    setState,
    store,
    subscribe,
    typingField: { current: null },
    typingStart: { current: undefined },
    viewer: { current: null },
  };
}

export function usePDFApp(): PDFApp {
  const app = use(PDFAppContext);

  if (!app) {
    throw new Error('PDFApp is missing');
  }
  return app;
}

export function usePDFState<Result>(
  selector: (state: PDFState) => Result,
): Result {
  return useStore(usePDFApp().store, selector);
}

/** The same objects for the pages that did not change, so that they are not shown again. */
function keepPages(pages: PageInfo[], newPages: PageInfo[]): PageInfo[] {
  const keptPages = newPages.map((newPage, index) => {
    const page = pages.at(index);

    return page?.id === newPage.id &&
      page.version === newPage.version &&
      page.height === newPage.height &&
      page.width === newPage.width
      ? page
      : newPage;
  });

  return keptPages.length === pages.length &&
    keptPages.every((page, index) => page === pages[index])
    ? pages
    : keptPages;
}
