import { createContext } from 'preact';
import { use } from 'preact/compat';
import { useStore } from 'zustand/react';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { createHistory, type History } from '@/apps/shared/utils/history';

import { Player } from '../engine/Player';
import { Thumbnails } from '../engine/Thumbnails';
import { type Film } from '../types/Film';
import { type Media, type MediaList } from '../types/Media';
import { type Selection } from '../types/Selection';
import { type Definition } from '../utils/frame';
import { type SavedFile, type SavedFilm } from './helpers/savedFilm';

export type Exporting = {
  definition: Definition;
  /** The film, when it was not written on the disk. */
  file?: File;
  /** From 0 to 1. */
  progress: number;
  status: 'asking' | 'saved' | 'saving';
  stop?: AbortController;
};

export type VideoApp = Pick<
  StoreApi<VideoState>,
  'getState' | 'setState' | 'subscribe'
> & {
  close: () => void;
  player: Player;
  store: StoreApi<VideoState>;
  thumbnails: Thumbnails;
};

export type VideoState = {
  /** The change being made, such as with a slider. It is undone at once. */
  editKey?: string;
  exporting?: Exporting;
  history: History<Film>;
  isMuted: boolean;
  isOpening: boolean;
  isPlaying: boolean;
  /** The clip that is dragged. */
  liftedId?: number;
  media: MediaList;
  message?: string;
  /** Files of the last film that have to be chosen again. */
  missingFiles: SavedFile[];
  savedFilm?: SavedFilm;
  selection?: Selection;
  status: 'empty' | 'open';
  /** In seconds of the film. */
  time: number;
  /** The setting that is open on a phone. */
  tool?: string;
};

export const NEW_FILM: Film = {
  clips: [],
  name: 'My film',
  ratio: '16:9',
  texts: [],
};

export const VideoAppContext = createContext<undefined | VideoApp>(undefined);
VideoAppContext.displayName = 'VideoAppContext';

export function createVideoApp(): VideoApp {
  const store = createStore<VideoState>(() => ({
    history: createHistory(NEW_FILM),
    isMuted: false,
    isOpening: false,
    isPlaying: false,
    media: {},
    missingFiles: [],
    status: 'empty',
    time: 0,
  }));
  const { getState, setState, subscribe } = store;
  const thumbnails = new Thumbnails();
  const player = new Player(
    () => ({ ...getState(), film: getState().history.present }),
    (time) => setState({ time }),
    () => setState({ isPlaying: false }),
    thumbnails,
  );

  subscribe(({ exporting }) => {
    if (exporting?.status !== 'saving') {
      player.update();
    }
  });

  return {
    close: () => {
      const { exporting, media } = getState();

      exporting?.stop?.abort();
      player.close();
      thumbnails.close();
      Object.values(media).forEach((item) => URL.revokeObjectURL(item!.url));
    },
    getState,
    player,
    setState,
    store,
    subscribe,
    thumbnails,
  };
}

export function useFilm<Result>(selector: (film: Film) => Result): Result {
  return useVideoState(({ history }) => selector(history.present));
}

export function useMedia(id: string | undefined): Media | undefined {
  return useVideoState(({ media }) =>
    id === undefined ? undefined : media[id],
  );
}

export function useVideoApp(): VideoApp {
  const app = use(VideoAppContext);

  if (!app) {
    throw new Error('VideoApp is missing');
  }
  return app;
}

export function useVideoState<Result>(
  selector: (state: VideoState) => Result,
): Result {
  return useStore(useVideoApp().store, selector);
}
