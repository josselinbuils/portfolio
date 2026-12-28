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

import { AboutDialog } from './components/AboutDialog/AboutDialog';
import { Bar } from './components/Bar/Bar';
import { CompressDialog } from './components/CompressDialog/CompressDialog';
import { ConfirmDialog } from './components/ConfirmDialog/ConfirmDialog';
import { EmptyState } from './components/EmptyState/EmptyState';
import { Notices } from './components/Notices/Notices';
import { PasswordForm } from './components/PasswordForm/PasswordForm';
import { SearchBar } from './components/SearchBar/SearchBar';
import { SidePanel } from './components/SidePanel/SidePanel';
import { SignatureDialog } from './components/SignatureDialog/SignatureDialog';
import { StatusNotice } from './components/StatusNotice';
import { Viewer } from './components/Viewer/Viewer';
import { useShortcuts } from './hooks/useShortcuts';
import classes from './PDF.module.css';
import { confirmLeaving, openFile } from './store/fileActions';
import { showError } from './store/messages';
import { insertPicture } from './store/objectActions';
import { insertFile } from './store/pageActions';
import { createPDFApp, type PanelTab, PDFAppContext } from './store/PDFApp';
import { getSelectedLines } from './store/selectionActions';
import { hasChanges } from './utils/hasChanges';
import { getSelectedString } from './utils/nativeSelection';
import { getLinesText } from './utils/textPlaces';

/** In pixels, below which the bar has no room for all that is used to read. */
const MIN_WIDTH_WITH_ALL = 740;
/** Below which the panel would cover too much of the pages. */
const MIN_WIDTH_WITH_PANEL = 800;

const PDF: WindowComponent = ({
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
  const [width] = useElementSize(contentRef);
  const isCompact = width > 0 && width < MIN_WIDTH_WITH_ALL;
  const isNarrow = width > 0 && width < MIN_WIDTH_WITH_PANEL;
  const compression = useStore(app.store, (state) => state.compression);
  const confirmation = useStore(app.store, (state) => state.confirmation);
  const isAboutOpen = useStore(app.store, (state) => state.isAboutOpen);
  const isChanged = useStore(app.store, hasChanges);
  const isSigning = useStore(app.store, (state) => state.isSigning);
  const name = useStore(app.store, (state) => state.file.name);
  const openId = useStore(app.store, (state) => state.openId);
  const panel = useStore(app.store, (state) => state.panel);
  const status = useStore(app.store, (state) => state.status);
  /** The bar of the reading has its own field for it. */
  const isSearching = useStore(
    app.store,
    ({ search, tool }) =>
      search !== undefined && (isCompact || tool !== 'read'),
  );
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

  useEffect(() => () => app.close(), [app]);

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
    <PDFAppContext value={app}>
      <Window
        active={active}
        className={classes.window}
        minHeight={720}
        minWidth={1160}
        ref={windowRef}
        title={name ? `${name}${isChanged ? ' •' : ''}` : 'PDF'}
        titleBarContent={<Bar isCompact={isCompact} />}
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
        <div className={classes.pdf} ref={contentRef} {...dropProps}>
          {status === 'open' && panel && (
            <SidePanel
              availableWidth={width}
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
                <div className={classes.pages}>
                  <Viewer key={openId} />
                  {isSearching && <SearchBar isFloating />}
                </div>
              </>
            )}
            {status === 'empty' && (
              <EmptyState
                coverProps={coverProps}
                isDraggingFiles={isDraggingFiles}
              />
            )}
            {status === 'locked' && <PasswordForm />}
            {status === 'loading' && <CursorDelayedLoader />}
            <StatusNotice />
            {isDraggingFiles && status !== 'empty' && (
              <div className={classes.dropZone} {...coverProps}>
                Drop a PDF to open it, or a picture to add it
              </div>
            )}
          </div>
          {isAboutOpen && <AboutDialog />}
          {compression && <CompressDialog source={compression} />}
          {confirmation && <ConfirmDialog {...confirmation} />}
          {isSigning && <SignatureDialog />}
        </div>
      </Window>
    </PDFAppContext>
  );
};

function isPDF({ name, type }: File): boolean {
  return type === 'application/pdf' || /\.pdf$/i.test(name);
}

export default PDF;
