import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore } from 'zustand/react';

import { CursorDelayedLoader } from '@/platform/components/CursorDelayedLoader/CursorDelayedLoader';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useElementSize } from '@/platform/hooks/useElementSize';
import { useEventListener } from '@/platform/hooks/useEventListener';
import { useFileDrop } from '@/platform/hooks/useFileDrop';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import { getDroppedHandle } from '@/platform/utils/getDroppedHandle';
import { isTyping } from '@/platform/utils/isTyping';

import { ConfirmDialog } from './components/ConfirmDialog/ConfirmDialog';
import { EmptyState } from './components/EmptyState/EmptyState';
import { Notices } from './components/Notices/Notices';
import { PasswordForm } from './components/PasswordForm/PasswordForm';
import { SearchBar } from './components/SearchBar/SearchBar';
import { SidePanel } from './components/SidePanel/SidePanel';
import { SignatureDialog } from './components/SignatureDialog/SignatureDialog';
import { StatusBar } from './components/StatusBar/StatusBar';
import { Toolbar } from './components/Toolbar/Toolbar';
import { Viewer } from './components/Viewer/Viewer';
import { useShortcuts } from './hooks/useShortcuts';
import classes from './PDFEditor.module.css';
import { confirmLeaving, openFile, openSample } from './store/fileActions';
import { showError } from './store/messages';
import { insertPicture } from './store/objectActions';
import { insertFile } from './store/pageActions';
import { createPDFApp, type PanelTab, PDFAppContext } from './store/PDFApp';
import { getSelectedLines } from './store/selectionActions';
import { hasChanges } from './utils/hasChanges';
import { getSelectedString } from './utils/nativeSelection';
import { getLinesText } from './utils/textPlaces';

/** In pixels, below which the panel would cover too much of the pages. */
const MIN_WIDTH_WITH_PANEL = 800;

const PDFEditor: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const { id: windowId, onClose } = injectedWindowProps;
  const [app] = useState(createPDFApp);
  const contentRef = useRef<HTMLDivElement>(null);
  /** Shown again once there is room for it. */
  const hiddenPanelRef = useRef<PanelTab>(undefined);
  /** Place in the list of pages where a file would be inserted. */
  const [dropIndex, setDropIndex] = useState<number>();
  const confirmation = useStore(app.store, (state) => state.confirmation);
  const isChanged = useStore(app.store, hasChanges);
  const isSigning = useStore(app.store, (state) => state.isSigning);
  const name = useStore(app.store, (state) => state.file.name);
  const openId = useStore(app.store, (state) => state.openId);
  const panel = useStore(app.store, (state) => state.panel);
  const status = useStore(app.store, (state) => state.status);
  const [width] = useElementSize(contentRef);
  const isNarrow = width > 0 && width < MIN_WIDTH_WITH_PANEL;
  const { coverProps, dropProps, isDraggingFiles } = useFileDrop(
    ([file], event) => {
      windowRef.current?.focus();
      setDropIndex(undefined);

      if (file.type.startsWith('image/') && status === 'open') {
        void insertPicture(app, file);
      } else if (!isPDF(file)) {
        showError(app, new Error('Only PDF files and pictures can be opened.'));
      } else if (dropIndex === undefined || status !== 'open') {
        void getDroppedHandle(event).then((handle) =>
          openFile(app, file, handle),
        );
      } else {
        void insertFile(app, dropIndex, file);
      }
    },
  );

  useEffect(() => {
    app.setState(({ panel: currentPanel }) => {
      if (!isNarrow) {
        return { panel: currentPanel ?? hiddenPanelRef.current };
      }
      hiddenPanelRef.current = currentPanel;
      return { panel: undefined };
    });
  }, [app, isNarrow]);

  useEffect(() => {
    void openSample(app);

    return () => app.close();
  }, [app]);

  useEffect(() => {
    if (isChanged) {
      const askFirst = (event: BeforeUnloadEvent) => event.preventDefault();

      window.addEventListener('beforeunload', askFirst);
      return () => window.removeEventListener('beforeunload', askFirst);
    }
  }, [isChanged]);

  useEventListener(
    'copy',
    (event) => {
      const text =
        getSelectedString(app) || getLinesText(getSelectedLines(app));

      if (
        text === '' ||
        app.getState().typing ||
        (isTyping(event) && event.target !== app.typingField.current)
      ) {
        return;
      }
      event.preventDefault();

      if (app.getState().info?.permissions.canCopy === false) {
        showError(
          app,
          new Error('The author of this file does not allow to copy its text.'),
        );
      } else {
        event.clipboardData?.setData('text/plain', text);
      }
    },
    active,
  );

  useEventListener(
    'paste',
    (event) => {
      const file = [...(event.clipboardData?.files ?? [])].find(({ type }) =>
        type.startsWith('image/'),
      );

      if (file && status === 'open') {
        event.preventDefault();
        void insertPicture(app, file);
      }
    },
    active,
  );

  useShortcuts(app, active);

  return (
    <Window
      active={active}
      className={classes.window}
      minHeight={720}
      minWidth={1120}
      ref={windowRef}
      title={name ? `${name}${isChanged ? ' •' : ''}` : 'PDFEditor'}
      titleClassName={classes.titleBar}
      {...injectedWindowProps}
      onClose={() => {
        if (isChanged) {
          windowManager.showWindow(windowId);
        }
        void confirmLeaving(app).then((canLeave) => {
          if (canLeave) {
            onClose(windowId);
          } else {
            windowRef.current?.focus();
          }
        });
      }}
    >
      <PDFAppContext value={app}>
        <div className={classes.pdfEditor} ref={contentRef} {...dropProps}>
          <Toolbar />
          <div className={classes.workspace}>
            {status === 'open' && panel && (
              <SidePanel
                coverProps={coverProps}
                dropIndex={dropIndex}
                isDraggingFiles={isDraggingFiles}
                key={openId}
                onDropIndexChange={setDropIndex}
              />
            )}
            <div className={classes.center}>
              {status === 'open' && (
                <>
                  <Notices key={openId} />
                  <SearchBar />
                  <Viewer key={openId} />
                </>
              )}
              {status === 'empty' && <EmptyState />}
              {status === 'locked' && <PasswordForm />}
              {status === 'loading' && <CursorDelayedLoader />}
              {isDraggingFiles && (
                <div className={classes.dropZone} {...coverProps}>
                  Drop a PDF to open it, or a picture to add it
                </div>
              )}
            </div>
          </div>
          <StatusBar />
          {confirmation && <ConfirmDialog {...confirmation} />}
          {isSigning && <SignatureDialog />}
        </div>
      </PDFAppContext>
    </Window>
  );
};

function isPDF({ name, type }: File): boolean {
  return type === 'application/pdf' || /\.pdf$/i.test(name);
}

export default PDFEditor;
