import { type StreamTargetChunk } from 'mediabunny';

import { type FilePickers } from '@/apps/shared/types/FilePickers';
import { download } from '@/platform/utils/download';
import { throttle } from '@/platform/utils/throttle';

import { canExport, exportFilm } from '../engine/exportFilm';
import { type Film } from '../types/Film';
import { getFilmLength } from '../utils/places';
import { type Exporting, type VideoApp } from './VideoApp';

const MP4 = {
  accept: { 'video/mp4': ['.mp4'] as string[] },
  description: 'MP4 video',
};
const PROGRESS_DELAY_MS = 100;

export function askExport(app: VideoApp): void {
  app.setState({
    exporting: { definition: 1080, progress: 0, status: 'asking' },
    isPlaying: false,
  });
}

export function closeExport({ getState, setState }: VideoApp): void {
  getState().exporting?.stop?.abort();
  setState({ exporting: undefined });
}

export function getFileName({ name }: Film): string {
  return `${name.trim().replace(/[/\\:*?"<>|]/g, '-') || 'My film'}.mp4`;
}

/** Writes the film on the disk, or downloads it once it is ready. */
export async function saveExport(app: VideoApp): Promise<void> {
  const { exporting, history, media, time: previousTime } = app.getState();
  const { present: film } = history;
  const { definition } = exporting!;
  const name = getFileName(film);
  const handle = await pickFileToSave(app, name);

  if (handle === null) {
    return;
  }
  const stop = new AbortController();
  const update = (change: Partial<Exporting>) =>
    app.setState((state) => ({
      exporting: state.exporting && { ...state.exporting, ...change },
    }));
  const duration = getFilmLength(film);
  const showProgress = throttle((time: number, canvas: OffscreenCanvas) => {
    if (app.getState().exporting?.stop === stop) {
      app.player.show(canvas);
      app.setState({ time });
      update({ progress: time / duration });
    }
  }, PROGRESS_DELAY_MS);
  let disk: FileSystemWritableFileStream | undefined;

  update({ progress: 0, status: 'saving', stop });

  try {
    if (!(await canExport(film, definition))) {
      throw new Error(
        'This browser cannot make a film of this size. Try a smaller one.',
      );
    }
    disk = await handle?.createWritable();

    const content = await exportFilm({
      definition,
      film,
      media,
      onProgress: showProgress,
      signal: stop.signal,
      writable: disk && createStream(disk),
    });
    await disk?.close();
    const file = content && new File([content], name, { type: content.type });

    if (file) {
      download(name, file);
    }
    update({ file, progress: 1, status: 'saved', stop: undefined });
  } catch (error) {
    await disk?.abort().catch(() => undefined);
    await removeIfEmpty(handle);

    if (!stop.signal.aborted) {
      app.setState({
        exporting: undefined,
        message: `The film could not be saved. ${(error as Error).message}`,
      });
    }
  }
  app.setState({ time: previousTime });
}

/** What is written only replaces the file once the film is complete. */
function createStream(
  disk: FileSystemWritableFileStream,
): WritableStream<StreamTargetChunk> {
  return new WritableStream({ write: async (chunk) => disk.write(chunk) });
}

/** `null` if the visitor cancels, and nothing if the browser can only download the film. */
async function pickFileToSave(
  app: VideoApp,
  suggestedName: string,
): Promise<FileSystemFileHandle | null | undefined> {
  const { showSaveFilePicker } = window as FilePickers;

  if (!showSaveFilePicker) {
    return undefined;
  }
  try {
    const handle = await showSaveFilePicker({ suggestedName, types: [MP4] });
    const { name, size } = await handle.getFile();

    if (
      size > 0 &&
      Object.values(app.getState().media).some(
        (media) => media?.file.name === name && media.file.size === size,
      )
    ) {
      app.setState({
        message: `${name} is used in the film. Choose another name.`,
      });
      return null;
    }
    return handle;
  } catch {
    return null;
  }
}

/** The browser creates the file as soon as its name is chosen. */
async function removeIfEmpty(
  handle: (FileSystemFileHandle & { remove?: () => Promise<void> }) | undefined,
): Promise<void> {
  try {
    if ((await handle?.getFile())?.size === 0) {
      await handle?.remove?.();
    }
  } catch {
    // It is not there any more
  }
}
