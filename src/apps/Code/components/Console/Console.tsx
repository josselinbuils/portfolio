import { faPlay } from '@fortawesome/free-solid-svg-icons/faPlay';
import { faStop } from '@fortawesome/free-solid-svg-icons/faStop';
import { faTrash } from '@fortawesome/free-solid-svg-icons/faTrash';
import cn from 'classnames';
import { type ComponentChildren, type Ref } from 'preact';
import { type PropsWithChildren } from 'preact/compat';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'preact/hooks';

import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useList } from '@/platform/hooks/useList';

import { type CodePosition } from '../../interfaces/CodePosition';
import { type SandboxLog } from '../../utils/sandbox/interfaces';
import { type Sandbox } from '../../utils/sandbox/Sandbox';
import { Shortcut } from '../Shortcut/Shortcut';
import { Toolbar } from '../Toolbar/Toolbar';
import { ToolButton } from '../ToolButton/ToolButton';
import { Logs } from './components/Logs/Logs';
import classes from './Console.module.css';
import { type Log } from './Log';
import { createLog } from './utils/createLog';
import { decorateConsole } from './utils/decorateConsole';
import { observeMutations } from './utils/observeMutations';

const MAX_LOGS = 1000;

export type ConsoleProps = PropsWithChildren & {
  active: boolean;
  /** Displayed over the whole width. */
  header?: ComponentChildren;
  isExecutable: boolean;
  onExecute: () => void;
  onShowPosition: (position: CodePosition) => void;
  /** Displayed as long as there is no log. */
  placeholder?: string;
  ref?: Ref<HTMLDivElement>;
  sandbox: Sandbox;
  /** Displayed above the logs. */
  summary?: ComponentChildren;
  tools?: ComponentChildren;
};

export const Console = ({
  active,
  children,
  header,
  isExecutable,
  onExecute,
  onShowPosition,
  placeholder,
  ref,
  sandbox,
  summary,
  tools,
}: ConsoleProps) => {
  const [logs, logManager] = useList<Log>([]);
  const [running, setRunning] = useState(false);
  const logsElementRef = useRef<HTMLDivElement>(null);

  const addLog = useCallback(
    (sandboxLog: SandboxLog) => {
      const log = createLog(sandboxLog);
      logManager.set((currentLogs) => [...currentLogs, log].slice(-MAX_LOGS));
    },
    [logManager],
  );

  useEffect(() => {
    if (active) {
      return decorateConsole(addLog);
    }
  }, [active, addLog]);

  useEffect(() => sandbox.logs.subscribe(addLog), [addLog, sandbox]);

  // Previous errors must not be taken for those of the new games
  useEffect(
    () => sandbox.gameRuns.subscribe(() => logManager.clear()),
    [logManager, sandbox],
  );

  useEffect(() => {
    const unsubscribe = sandbox.running.subscribe(setRunning);

    return () => {
      unsubscribe();
      sandbox.stop();
    };
  }, [sandbox]);

  useLayoutEffect(() => {
    const logsElement = logsElementRef.current as HTMLElement;

    return observeMutations(logsElement, () => {
      logsElement.scrollTop = logsElement.scrollHeight;
    });
  }, []);

  function toggleRun(): void {
    if (running) {
      sandbox.stop();
    } else if (isExecutable) {
      onExecute();
    }
  }

  useKeyMap({ 'CtrlCmd+E': toggleRun }, active);

  return (
    <div className={classes.console} ref={ref}>
      <Toolbar className={classes.toolbar}>
        <ToolButton
          disabled={!running && !isExecutable}
          icon={running ? faStop : faPlay}
          onClick={toggleRun}
          title={
            <>
              {running ? 'Stop' : 'Execute'}&nbsp;
              <Shortcut keys={['CtrlCmd', 'E']} />
            </>
          }
        />
        {tools}
        <ToolButton
          disabled={logs.length === 0}
          icon={faTrash}
          onClick={() => logManager.clear()}
          title="Clear"
        />
      </Toolbar>
      <div className={classes.content}>
        {header}
        <div className={classes.body}>
          {children}
          <div className={classes.side}>
            <div
              className={cn(classes.sideContent, {
                [classes.withLogs]: logs.length > 0,
              })}
            >
              {summary && <div className={classes.summary}>{summary}</div>}
              <Logs
                className={classes.logs}
                logs={logs}
                onShowPosition={onShowPosition}
                placeholder={placeholder}
                ref={logsElementRef}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
