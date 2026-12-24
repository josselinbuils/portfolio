import { faPlay } from '@fortawesome/free-solid-svg-icons/faPlay';
import { faStop } from '@fortawesome/free-solid-svg-icons/faStop';
import { faTrash } from '@fortawesome/free-solid-svg-icons/faTrash';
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

import { type SandboxLog } from '../../utils/sandbox/interfaces';
import { type Sandbox, type SandboxGame } from '../../utils/sandbox/Sandbox';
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
  codeToExec: string | undefined;
  /** Game that the code can start. */
  game?: SandboxGame;
  /** Displayed above the logs. */
  header?: ComponentChildren;
  ref?: Ref<HTMLDivElement>;
  sandbox: Sandbox;
  showGameLogs: boolean;
  tools?: ComponentChildren;
};

export const Console = ({
  active,
  children,
  codeToExec = '',
  game,
  header,
  ref,
  sandbox,
  showGameLogs,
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
    } else if (codeToExec) {
      sandbox.run(codeToExec, game);
    }
  }

  useKeyMap({ 'CtrlCmd+E': toggleRun }, active);

  return (
    <div className={classes.console} ref={ref}>
      <Toolbar className={classes.toolbar}>
        <ToolButton
          disabled={!running && !codeToExec}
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
          <Logs
            className={classes.logs}
            logs={
              showGameLogs
                ? logs
                : logs.filter(({ onClick }) => onClick === undefined)
            }
            ref={logsElementRef}
          />
        </div>
      </div>
    </div>
  );
};
