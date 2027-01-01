import { type FilePickers } from '@/apps/shared/types/FilePickers';
import { createHistory } from '@/apps/shared/utils/history';
import { pickFiles } from '@/apps/shared/utils/pickFiles';
import { throttle } from '@/platform/utils/throttle';

import { openMedia } from '../engine/openMedia';
import { type Film } from '../types/Film';
import { type Media, type MediaId } from '../types/Media';
import { addClips } from '../utils/editFilm';
import { getClosestRatio } from '../utils/frame';
import { edit, select } from './filmActions';
import {
  readSavedFilm,
  type SavedFile,
  saveFile,
  saveFilm,
} from './helpers/savedFilm';
import { NEW_FILM, type VideoApp } from './VideoApp';

export type PickedFile = { file: File; handle?: FileSystemFileHandle };

type HandleToAllow = FileSystemFileHandle & {
  requestPermission: (options: { mode: 'read' }) => Promise<string>;
};

type Kind = 'audio' | 'image' | 'video';

const ALL_KINDS: Kind[] = ['video', 'image', 'audio'];
const MUSIC = { fadeIn: 0, fadeOut: 2, volume: 50 };
const SAVE_DELAY_MS = 1000;

/** Adds videos and pictures after the clip selected, and the last sound as the music. */
export async function addFiles(
  app: VideoApp,
  files: PickedFile[],
): Promise<void> {
  const medias = await openFiles(app, files);
  const shown = medias.filter(({ kind }) => kind !== 'sound');
  const sound = medias.findLast(({ kind }) => kind === 'sound');
  const { history, selection, status } = app.getState();

  if (status === 'empty' && shown.length > 0) {
    app.setState({
      history: createHistory({
        ...addClips(NEW_FILM, shown, undefined),
        music: sound && { ...MUSIC, mediaId: sound.id },
        ratio: getClosestRatio(shown[0]),
      }),
      missingFiles: [],
      savedFilm: undefined,
      selection: undefined,
      status: 'open',
      time: 0,
    });
    return;
  }
  if (status === 'empty') {
    if (sound) {
      app.setState({ message: 'Add a video or a picture first.' });
    }
    return;
  }
  const afterId = selection?.kind === 'clip' ? selection.id : undefined;
  const previousIds = history.present.clips.map(({ id }) => id);

  if (medias.length > 0) {
    edit(app, (film) => ({
      ...addClips(film, shown, afterId),
      music: sound
        ? { ...MUSIC, ...film.music, mediaId: sound.id }
        : film.music,
    }));
  }
  const firstClip = app
    .getState()
    .history.present.clips.find(({ id }) => !previousIds.includes(id));

  if (firstClip) {
    select(app, { id: firstClip.id, kind: 'clip' });
  } else if (sound) {
    app.setState({ selection: { kind: 'music' }, tool: 'musicVolume' });
  }
}

/** Opens the last film. The browser may ask for the permission to read its files. */
export async function continueFilm(app: VideoApp): Promise<void> {
  const { media, savedFilm } = app.getState();

  if (savedFilm) {
    const { files, film } = savedFilm;
    const usedFiles = files.filter(
      ({ id }) => !media[id] && getMediaIds(film).includes(id),
    );
    const found = await Promise.all(usedFiles.map(readSavedFile));

    await openSavedFilm(
      app,
      usedFiles.flatMap(({ id }, index) => {
        const file = found[index];
        return file ? [{ file, id }] : [];
      }),
    );
  }
}

/** Without the files that were not found. */
export function continueWithoutFiles(app: VideoApp): void {
  const { media, savedFilm } = app.getState();

  if (savedFilm) {
    const { film } = savedFilm;

    openFilm(app, {
      ...film,
      clips: film.clips.filter(({ mediaId }) => media[mediaId]),
      music: film.music && media[film.music.mediaId] ? film.music : undefined,
    });
  }
}

/** Gives the files of the last film that the browser could not read by itself. */
export async function findFiles(
  app: VideoApp,
  files: PickedFile[],
): Promise<void> {
  const { missingFiles } = app.getState();

  await openSavedFilm(
    app,
    files.flatMap(({ file, handle }) => {
      const sameNames = missingFiles.filter(({ name }) => name === file.name);
      const missing =
        sameNames.find(({ size }) => size === file.size) ??
        sameNames.at(0) ??
        missingFiles.find(({ size }) => size === file.size);

      return missing ? [{ file, handle, id: missing.id }] : [];
    }),
  );
}

/** Keeps the last film in the browser while it is edited. Returns how to stop it. */
export function keepFilm(app: VideoApp): () => void {
  const save = throttle((film: Film) => {
    // With the files that are not in the film yet, or not any more
    void saveFilm(film, Object.keys(app.getState().media));
  }, SAVE_DELAY_MS);

  void readSavedFilm().then((savedFilm) => {
    if (app.getState().status === 'empty') {
      app.setState({ savedFilm });
    }
  });

  return app.subscribe(({ history, status }, previous) => {
    if (status === 'open' && history !== previous.history) {
      save(history.present);
    }
  });
}

/** The last film can still be opened from there. */
export function leaveFilm(app: VideoApp): void {
  const { history } = app.getState();

  app.setState({
    exporting: undefined,
    isPlaying: false,
    message: undefined,
    savedFilm: { files: [], film: history.present },
    selection: undefined,
    status: 'empty',
  });
}

export async function pickAndAdd(app: VideoApp, kinds?: Kind[]): Promise<void> {
  await addFiles(app, await pickMedia(kinds));
}

export async function pickAndFind(app: VideoApp): Promise<void> {
  await findFiles(app, await pickMedia());
}

function getMediaIds({ clips, music }: Film): MediaId[] {
  return [
    ...new Set([
      ...clips.map(({ mediaId }) => mediaId),
      ...(music ? [music.mediaId] : []),
    ]),
  ];
}

/** Tells the visitor about the files that cannot be read. */
async function openFiles(
  app: VideoApp,
  files: (PickedFile & { id?: MediaId })[],
): Promise<Media[]> {
  app.setState({ isOpening: true, message: undefined });

  const results = await Promise.allSettled(
    files.map(async ({ file, handle, id }) => {
      const media = await openMedia(file, id);

      void saveFile(media.id, file, handle);
      return media;
    }),
  );
  const medias = results.flatMap((result) =>
    result.status === 'fulfilled' ? [result.value] : [],
  );
  const errors = results.flatMap((result) =>
    result.status === 'rejected' ? [(result.reason as Error).message] : [],
  );

  app.setState(({ media }) => ({
    isOpening: false,
    media: {
      ...media,
      ...Object.fromEntries(medias.map((item) => [item.id, item])),
    },
    message: errors.length > 0 ? errors.join(' ') : undefined,
  }));
  return medias;
}

function openFilm({ setState }: VideoApp, film: Film): void {
  setState({
    history: createHistory(film),
    missingFiles: [],
    savedFilm: undefined,
    selection: undefined,
    status: film.clips.length > 0 ? 'open' : 'empty',
    time: 0,
  });
}

/** Once all its files are there. */
async function openSavedFilm(
  app: VideoApp,
  files: (PickedFile & { id: MediaId })[],
): Promise<void> {
  await openFiles(app, files);

  const { media, savedFilm } = app.getState();

  if (savedFilm) {
    const missingFiles = savedFilm.files.filter(
      ({ id }) => !media[id] && getMediaIds(savedFilm.film).includes(id),
    );

    if (missingFiles.length > 0) {
      app.setState({ missingFiles });
    } else {
      openFilm(app, savedFilm.film);
    }
  }
}

/** None if the visitor cancels. */
async function pickMedia(kinds = ALL_KINDS): Promise<PickedFile[]> {
  const types = kinds.map((kind) => `${kind}/*`);
  const { showOpenFilePicker } = window as FilePickers;

  if (!showOpenFilePicker) {
    return (await pickFiles(types.join())).map((file) => ({ file }));
  }
  try {
    const handles = await showOpenFilePicker({
      multiple: true,
      types: [
        {
          accept: Object.fromEntries(types.map((type) => [type, []])),
          description: 'Videos, pictures and music',
        },
      ],
    });
    return await Promise.all(
      handles.map(async (handle) => ({ file: await handle.getFile(), handle })),
    );
  } catch {
    return [];
  }
}

/** Nothing if it was moved, or if the visitor refuses. */
async function readSavedFile({
  content,
  handle,
}: SavedFile): Promise<File | undefined> {
  try {
    if (handle) {
      await (handle as HandleToAllow).requestPermission({ mode: 'read' });
      return await handle.getFile();
    }
    // Fails if the browser has lost it
    await content?.slice(0, 1).arrayBuffer();
    return content;
  } catch {
    return undefined;
  }
}
