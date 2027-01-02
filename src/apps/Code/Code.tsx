import { faCamera } from '@fortawesome/free-solid-svg-icons/faCamera';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons/faCircleInfo';
import { faFileCirclePlus } from '@fortawesome/free-solid-svg-icons/faFileCirclePlus';
import { faFolderOpen } from '@fortawesome/free-solid-svg-icons/faFolderOpen';
import { faTableColumns } from '@fortawesome/free-solid-svg-icons/faTableColumns';
import { faTimes } from '@fortawesome/free-solid-svg-icons/faTimes';
import { faUsers } from '@fortawesome/free-solid-svg-icons/faUsers';
import cn from 'classnames';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useMenu } from '@/platform/components/Menu/useMenu';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useEventListener } from '@/platform/hooks/useEventListener';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useList } from '@/platform/hooks/useList';
import { useMemState } from '@/platform/hooks/useMemState';
import { useStoredState } from '@/platform/hooks/useStoredState';
import { cancelable } from '@/platform/utils/cancelable';
import { createDragAndDropHandler } from '@/platform/utils/createDragAndDropHandler';

import classes from './Code.module.css';
import { Console } from './components/Console/Console';
import { Editor } from './components/Editor/Editor';
import { Shortcut } from './components/Shortcut/Shortcut';
import { StatusBar } from './components/StatusBar/StatusBar';
import { Tab } from './components/Tab/Tab';
import { Tabs } from './components/Tabs/Tabs';
import { Toolbar } from './components/Toolbar/Toolbar';
import { PopoverToolButton } from './components/ToolButton/PopoverToolButton';
import { ToolButton } from './components/ToolButton/ToolButton';
import { SHARED_FILENAME, SUPPORTED_LANGUAGES } from './constants';
import { MatchHeader } from './games/shared/components/MatchHeader';
import { MatchPanel } from './games/shared/components/MatchPanel';
import { MatchSummary } from './games/shared/components/MatchSummary';
import { MatchTools } from './games/shared/components/MatchTools';
import { MoveList } from './games/shared/components/MoveList';
import { ShownBoard } from './games/shared/components/ShownBoard';
import { useFileSync } from './hooks/useFileSync/useFileSync';
import { useMatch } from './hooks/useMatch';
import { type ClientState } from './interfaces/ClientState';
import { type CodePosition } from './interfaces/CodePosition';
import { type EditorFile } from './interfaces/EditorFile';
import { type SupportedLanguage } from './interfaces/SupportedLanguage';
import { fileSaver, type StoredFile } from './utils/fileSaver';
import { getExtensionFromLanguage } from './utils/getExtensionFromLanguage';
import { getFreeName } from './utils/getFreeName';
import { getLanguageService } from './utils/getLanguageService';
import { highlightCode } from './utils/highlightCode/highlightCode';
import { Sandbox } from './utils/sandbox/Sandbox';
import { showShortcuts } from './utils/showShortcuts';

const ACTIVE_FILENAME_KEY = 'code-editor-active-file';

const isSmallScreen = () => matchMedia('(max-width: 600px)').matches;

const Code: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [files, fileManager] = useList<EditorFile>(fileSaver.loadFiles);
  const [activeFilename, previouslyActiveFilename, setActiveFilename] =
    useMemState<string>(() => {
      const storedFilename = localStorage.getItem(ACTIVE_FILENAME_KEY);
      return (files.find(({ name }) => name === storedFilename) ?? files[0])
        .name;
    });
  const [codeToExec, setCodeToExec] = useState('');
  const [cursorPosition, setCursorPosition] = useState({
    offset: 0,
    x: 0,
    y: 0,
  });
  const [chosenConsoleHeight, setChosenConsoleHeight] = useState<string>();
  const [canShowPanel, setCanShowPanel] = useState(() => !isSmallScreen());
  const [gameLayout, setGameLayout] = useStoredState('code-editor-game-layout');
  const [positionToShow, setPositionToShow] = useState<CodePosition>();
  const [clientState, setClientState] = useState<ClientState>();
  const [sandbox] = useState(() => new Sandbox());
  const { menuElement, showMenu } = useMenu();
  const consoleElementRef = useRef<HTMLDivElement>(null);
  const resizeStartHandler = createDragAndDropHandler(onResizeStart);

  // It may have been closed on another device
  const activeFile =
    files.find(({ name }) => name === activeFilename) ?? files[0];
  const [code, setCode] = useState(activeFile.content);
  const visitors = clientState?.cursors ?? [];

  const match = useMatch(activeFile, sandbox);
  const isPanelDisplayed =
    match !== undefined && canShowPanel && gameLayout === 'panel';
  const isMatchInConsole = match !== undefined && !isPanelDisplayed;

  const newFileMenuItems = SUPPORTED_LANGUAGES.map(({ label, language }) => ({
    onClick: () => createFile(language),
    title: label,
  }));

  const openTitle = (
    <>
      Open&nbsp;
      <Shortcut keys={['CtrlCmd', 'O']} />
    </>
  );

  const changeCode = useCallback(
    (newCode: string) => {
      // oxlint-disable-next-line react-hooks/immutability
      activeFile.content = newCode;
      setCode(newCode);
    },
    [activeFile],
  );

  useEffect(() => fileSaver.saveFiles(files), [code, files]);

  const { closedFiles, forgetCount, hasFailed, keepClosedFile } = useFileSync(
    files,
    code,
    fileManager.set,
  );

  useEffect(
    () => localStorage.setItem(ACTIVE_FILENAME_KEY, activeFilename),
    [activeFilename],
  );

  useEffect(() => {
    const languageService = getLanguageService(activeFile.language);
    const [transpilePromise, cancelTranspilePromise] = cancelable(
      Promise.resolve(languageService.transpile(code)),
    );
    void transpilePromise.then(setCodeToExec);
    return cancelTranspilePromise;
  }, [activeFile.language, code]);

  useEventListener('resize', () => setCanShowPanel(!isSmallScreen()));

  useKeyMap({
    'CtrlCmd+O': () => open(undefined),
    'CtrlCmd+P': openNewFileMenu,
  });

  function closeFile(name: string): void {
    const fileToClose = files.find((file) => file.name === name) as EditorFile;
    keepClosedFile(fileToClose);

    if (activeFile.name === name) {
      const isPreviouslyActiveFileStillOpen = files.some(
        (file) => file.name === previouslyActiveFilename,
      );
      const newActiveFilename = isPreviouslyActiveFileStillOpen
        ? (previouslyActiveFilename as string)
        : (files.find((file) => file !== fileToClose) as EditorFile).name;

      setActiveFilename(newActiveFilename);
    }

    const updatedFiles = [...files];
    updatedFiles.splice(files.indexOf(fileToClose), 1);
    fileManager.set(updatedFiles);
  }

  function createFile(language: SupportedLanguage): void {
    const maxIndex = Math.max(
      ...files.map((file) =>
        parseInt(
          file.name.startsWith('local') ? file.name.slice(5, -3) || '0' : '-1',
          10,
        ),
      ),
    );

    const name = `local${
      maxIndex > -1 ? maxIndex + 1 : ''
    }.${getExtensionFromLanguage(language)}`;

    fileManager.push({
      content: '',
      language,
      name,
      shared: false,
    });
    setActiveFilename(name);
  }

  async function downloadCodeSnippetAsPng(): Promise<void> {
    const { downloadAsPng } =
      await import('./utils/exportAsImage/exportAsImage');
    await downloadAsPng(code, highlightCode(code, activeFile.language, 'html'));
  }

  async function downloadCodeSnippetAsSvg(): Promise<void> {
    const { downloadAsSvg } =
      await import('./utils/exportAsImage/exportAsImage');
    await downloadAsSvg(code, highlightCode(code, activeFile.language, 'html'));
  }

  function execute(): void {
    sandbox.run({ code: codeToExec, fileName: activeFile.name, game: match });
  }

  function onResizeStart(
    downEvent: PointerEvent,
  ): ((moveEvent: PointerEvent) => void) | void {
    if (consoleElementRef.current === null) {
      return;
    }

    const startHeightPx = consoleElementRef.current.clientHeight;
    const totalHeightPx = consoleElementRef.current.parentElement!.clientHeight;
    const startY = downEvent.clientY;

    return (moveEvent: PointerEvent) => {
      const newHeightPx = startHeightPx + startY - moveEvent.clientY;
      const newHeightPercent = (100 * newHeightPx) / totalHeightPx;
      const newHeightBounded = Math.min(Math.max(newHeightPercent, 0), 100);

      setChosenConsoleHeight(`${Math.round(newHeightBounded * 100) / 100}%`);
    };
  }

  async function open(file?: File): Promise<void> {
    try {
      const { openFile } = await import('./utils/openFile');
      const editorFile = await openFile(file);

      if (editorFile !== undefined) {
        if (files.some(({ name }) => name === editorFile.name)) {
          closeFile(editorFile.name);
        }
        fileManager.push(editorFile);
        setActiveFilename(editorFile.name);
      }
    } catch (error) {
      console.error(error);
    }
  }

  async function openCodeSnippetAsPng(): Promise<void> {
    const { openAsPng } = await import('./utils/exportAsImage/exportAsImage');
    await openAsPng(code, highlightCode(code, activeFile.language, 'html'));
  }

  function openNewFileMenu(): void {
    const windowElement = windowRef.current?.windowRef.current;

    if (!windowElement) {
      return;
    }

    const { height, width, x, y } = windowElement.getBoundingClientRect();

    showMenu({
      className: cn(classes.menu, classes.newFileMenu),
      items: newFileMenuItems,
      makeFirstItemActive: true,
      position: {
        x: Math.round(x + width / 2),
        y: Math.round(y + height / 3),
      },
    });
  }

  function reopenFile(file: StoredFile): void {
    const name = getFreeName(
      file.name,
      files.map((openFile) => openFile.name),
    );
    fileManager.push({ ...file, name });
    setActiveFilename(name);
  }

  function showPosition(position: CodePosition): void {
    // The file may have been closed since its execution
    if (files.some(({ name }) => name === position.fileName)) {
      setActiveFilename(position.fileName);
      setPositionToShow(position);
    }
  }

  return (
    <Window
      active={active}
      className={classes.codeEditorWindow}
      minHeight={675}
      minWidth={900}
      ref={windowRef}
      title="Code"
      titleClassName={classes.codeEditorTitleBar}
      {...injectedWindowProps}
    >
      <div
        className={cn(classes.code, {
          [classes.withMatchHeader]: isMatchInConsole,
          [classes.withPanel]: isPanelDisplayed,
        })}
        style={
          chosenConsoleHeight && { '--console-height': chosenConsoleHeight }
        }
      >
        <div className={classes.editor}>
          <Toolbar className={classes.toolbar}>
            <PopoverToolButton
              icon={faFileCirclePlus}
              menu={{ items: newFileMenuItems }}
              title={
                <>
                  New&nbsp;
                  <Shortcut keys={['CtrlCmd', 'P']} />
                </>
              }
            />
            {closedFiles.length > 0 ? (
              <PopoverToolButton
                icon={faFolderOpen}
                menu={{
                  items: [
                    { onClick: () => void open(), title: 'Choose a file…' },
                    ...closedFiles.map((file) => ({
                      onClick: () => reopenFile(file),
                      title: (
                        <>
                          {file.name}{' '}
                          <span className={classes.preview}>
                            {file.content.trim().slice(0, 40)}
                          </span>
                        </>
                      ),
                    })),
                  ],
                }}
                title={openTitle}
              />
            ) : (
              <ToolButton
                icon={faFolderOpen}
                onClick={() => open()}
                title={openTitle}
              />
            )}
            <PopoverToolButton
              disabled={code.length === 0}
              icon={faCamera}
              menu={{
                items: (
                  [
                    ['Open', openCodeSnippetAsPng],
                    ['Download as PNG', downloadCodeSnippetAsPng],
                    ['Download as SVG', downloadCodeSnippetAsSvg],
                  ] as const
                ).map(([title, onClick]) => ({ onClick, title })),
              }}
              title="Export as image"
            />
            <ToolButton
              icon={faCircleInfo}
              onClick={showShortcuts}
              title="Show shortcuts"
            />
            {match && canShowPanel && (
              <ToolButton
                icon={faTableColumns}
                onClick={() =>
                  setGameLayout(isPanelDisplayed ? 'tabs' : 'panel')
                }
                title={
                  isPanelDisplayed
                    ? 'Show the game in the console'
                    : 'Show the game beside the code'
                }
              />
            )}
          </Toolbar>
          <Tabs className={classes.tabs}>
            {files.map(({ name, shared }, index) => (
              <Tab
                icon={shared ? faUsers : undefined}
                key={name}
                onClick={() => setActiveFilename(name)}
                selected={name === activeFile.name}
                title={shared ? describeVisitors(visitors.length) : undefined}
              >
                {name}
                {shared &&
                  visitors.map(({ clientID, color }) => (
                    <span
                      className={classes.visitor}
                      key={clientID}
                      style={{ background: color }}
                    />
                  ))}
                {index >= fileSaver.defaultFiles.length && (
                  <FontAwesomeIcon
                    className={classes.close}
                    icon={faTimes}
                    onClick={(event: Event) => {
                      event.stopPropagation();
                      closeFile(name);
                    }}
                  />
                )}
              </Tab>
            ))}
          </Tabs>
          <Editor
            activeFile={activeFile}
            className={classes.editor}
            code={code}
            historyKey={forgetCount}
            onChange={changeCode}
            onClientStateUpdate={setClientState}
            onCursorPositionUpdate={setCursorPosition}
            positionToShow={positionToShow}
          />
        </div>
        <div className={classes.resizeBar} onPointerDown={resizeStartHandler} />
        <Console
          active={active}
          header={isMatchInConsole && <MatchHeader match={match} />}
          isExecutable={codeToExec !== ''}
          onExecute={execute}
          onShowPosition={showPosition}
          placeholder={match && 'Your console.log() lines come here.'}
          ref={consoleElementRef}
          sandbox={sandbox}
          summary={
            isMatchInConsole && <MatchSummary match={match} onRun={execute} />
          }
          tools={match && <MatchTools match={match} />}
        >
          {isMatchInConsole && (
            <>
              <div
                className={cn(classes.game, {
                  [classes.withWideBoard]: match.definition.boardRatio > 1,
                })}
              >
                <ShownBoard className={classes.board} match={match} />
                <div className={classes.verticalBar} />
                <MoveList className={classes.moves} match={match} />
              </div>
              <div className={cn(classes.verticalBar, classes.gameBar)} />
            </>
          )}
        </Console>
        {isPanelDisplayed && (
          <>
            <div className={cn(classes.verticalBar, classes.panelBar)} />
            <MatchPanel
              className={classes.panel}
              match={match}
              onRun={execute}
            />
          </>
        )}
        <StatusBar
          className={classes.statusBar}
          cursorPosition={cursorPosition}
          message={
            activeFile.shared && !clientState?.isConnected
              ? `Connecting, ${SHARED_FILENAME} is read-only`
              : hasFailed
                ? 'Your files could not be saved on the site'
                : undefined
          }
        />
      </div>
      {menuElement}
    </Window>
  );
};

function describeVisitors(count: number): string {
  const visitors = `${count} ${count === 1 ? 'other' : 'others'} here`;
  return `Shared live with every visitor${count > 0 ? `, ${visitors}` : ''}`;
}

export default Code;
