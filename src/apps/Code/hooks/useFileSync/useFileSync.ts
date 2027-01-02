import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useEventListener } from '@/platform/hooks/useEventListener';
import { changeStoredValue } from '@/platform/services/ownerStorage';
import { isOwnerBrowser, useSessionStore } from '@/platform/services/session';

import { type EditorFile } from '../../interfaces/EditorFile';
import {
  getFilesToStore,
  restoreFiles,
  type StoredFile,
} from '../../utils/fileSaver';
import { areSameFiles, hasFile, mergeFiles } from './helpers/mergeFiles';

type SyncedFiles = {
  /** The last one first. In the browser, only the ones to send. */
  closed: StoredFile[];
  files: StoredFile[];
};

const MAX_CLOSED_COUNT = 20;
const NO_FILES: SyncedFiles = { closed: [], files: [] };
const QUIET_MS = 1000;
const SYNCED_KEY = 'code-editor-synced-files';

/** Keeps the files of the owner on the site, the same on all their devices. */
export function useFileSync(
  files: EditorFile[],
  code: string,
  onChange: (files: EditorFile[]) => void,
): {
  closedFiles: StoredFile[];
  /** Changes when the synced files leave the browser, so that undoing does not show them again. */
  forgetCount: number;
  hasFailed: boolean;
  /** To call before a file is removed, so that it can be opened again. */
  keepClosedFile: (file: EditorFile) => void;
} {
  const { isSignedIn } = useSessionStore();
  const [closedFiles, setClosedFiles] = useState<StoredFile[]>([]);
  const [forgetCount, setForgetCount] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);
  const filesRef = useDynamicRef(files);
  const lastSyncRef = useRef(Promise.resolve());
  const [initialSynced] = useState(readSyncedFiles);
  /** Of this page, as another one may have changed the ones of the browser. */
  const syncedRef = useRef(initialSynced);

  /** The files that stay the same keep their object, as their view depends on it. */
  const show = useCallback(
    (storedFiles: StoredFile[]) => {
      // At once, as another sync may follow before they are rendered
      filesRef.current = restoreFiles(storedFiles).map(
        (file) =>
          filesRef.current.find(
            (current) =>
              current.name === file.name &&
              (current.shared || current.content === file.content),
          ) ?? file,
      );
      onChange(filesRef.current);
    },
    [filesRef, onChange],
  );

  const sync = useCallback(() => {
    lastSyncRef.current = lastSyncRef.current.then(async () => {
      if (!useSessionStore.getState().isSignedIn) {
        return;
      }
      const sent = getFilesToStore(filesRef.current);
      const synced = syncedRef.current;

      try {
        const saved = await changeStoredValue<SyncedFiles>(
          'code-files',
          (remote = NO_FILES) => {
            const merged = mergeFiles(synced.files, sent, remote.files);
            const closed = [
              ...synced.closed,
              ...remote.closed.filter((file) => !hasFile(synced.closed, file)),
            ]
              .filter((file) => !hasContent(merged, file))
              .slice(0, MAX_CLOSED_COUNT);

            return areSameFiles(merged, remote.files) &&
              areSameFiles(closed, remote.closed)
              ? remote
              : { closed, files: merged };
          },
        );

        if (!useSessionStore.getState().isSignedIn) {
          return;
        }
        // Some may have been changed or closed meanwhile
        const local = getFilesToStore(filesRef.current);
        const newFiles = mergeFiles(sent, local, saved.files);

        syncedRef.current = {
          closed: syncedRef.current.closed.filter(
            (file) => !synced.closed.includes(file),
          ),
          files: saved.files,
        };
        writeSyncedFiles(syncedRef.current);

        if (!areSameFiles(newFiles, local)) {
          show(newFiles);
        }
        setClosedFiles(saved.closed);
        setHasFailed(false);
      } catch {
        setHasFailed(true);
      }
    });
  }, [filesRef, show]);

  useEffect(() => {
    if (isSignedIn) {
      sync();
    }
  }, [isSignedIn, sync]);

  useEffect(() => {
    if (!isSignedIn) {
      return;
    }
    const synced = syncedRef.current;
    // Goes with the files, which are also kept in the browser at each change
    writeSyncedFiles(synced);

    if (
      synced.closed.length > 0 ||
      !areSameFiles(getFilesToStore(files), synced.files)
    ) {
      const timeoutId = setTimeout(sync, QUIET_MS);
      return () => clearTimeout(timeoutId);
    }
  }, [code, files, isSignedIn, sync]);

  useEventListener('focus', sync);

  useEffect(() => {
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [sync]);

  // Before they are displayed, as the computer may not be the one of the owner
  useLayoutEffect(() => {
    if (!isSignedIn && !isOwnerBrowser()) {
      const synced = syncedRef.current;

      if (synced.files.length > 0) {
        show(
          getFilesToStore(filesRef.current).filter(
            (file) => !hasFile(synced.files, file),
          ),
        );
        setForgetCount((count) => count + 1);
      }
      syncedRef.current = NO_FILES;
      localStorage.removeItem(SYNCED_KEY);
    }
  }, [filesRef, isSignedIn, show]);

  function keepClosedFile(file: EditorFile): void {
    if (isSignedIn && file.content) {
      syncedRef.current = {
        ...syncedRef.current,
        closed: [...getFilesToStore([file]), ...syncedRef.current.closed],
      };
    }
  }

  return {
    closedFiles: isSignedIn
      ? closedFiles.filter((file) => !hasContent(files, file))
      : [],
    forgetCount,
    hasFailed: isSignedIn && hasFailed,
    keepClosedFile,
  };
}

function hasContent(files: StoredFile[], { content }: StoredFile): boolean {
  return files.some((file) => file.content === content);
}

function readSyncedFiles(): SyncedFiles {
  return (
    (JSON.parse(
      localStorage.getItem(SYNCED_KEY) ?? 'null',
    ) as SyncedFiles | null) ?? NO_FILES
  );
}

function writeSyncedFiles(synced: SyncedFiles): void {
  localStorage.setItem(SYNCED_KEY, JSON.stringify(synced));
}
