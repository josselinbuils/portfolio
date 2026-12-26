import { Deferred } from '@josselinbuils/utils/Deferred';
import { useEffect, useRef, useState } from 'preact/hooks';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useList } from '@/platform/hooks/useList';
import { isMacOs } from '@/platform/utils/keys';

import { About } from './executors/About/About';
import { type AsyncExecutor, isAsyncExecutor } from './executors/AsyncExecutor';
import { BashError } from './executors/BashError/BashError';
import { Command } from './executors/Command/Command';
import { type Executor } from './executors/Executor';
import { UserQuery } from './executors/UserQuery';
import classes from './Terminal.module.css';

const executors: Record<string, () => Promise<AsyncExecutor | Executor>> = {
  about: () => Promise.resolve(About),
  bm: async () =>
    (await import('./executors/BuildManager/BuildManager')).BuildManager,
  help: async () => (await import('./executors/Help')).Help,
  kill: async () => (await import('./executors/Kill')).Kill,
  open: async () => (await import('./executors/Open')).Open,
  ps: async () => (await import('./executors/Ps')).Ps,
};

const initialExecutions: Execution[] = [
  {
    args: ['about'],
    executor: Command,
    id: 0,
  },
  {
    args: [],
    executor: About,
    id: 1,
  },
];

const Terminal: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [caretIndex, setCaretIndex] = useState(0);
  const [commands, commandManager] = useList<string>([
    'bm logs -f',
    initialExecutions[0].args[0],
  ]);
  const [commandIndex, setCommandIndex] = useState(commands.length);
  const [executions, executionManager] = useList<Execution>(initialExecutions);
  const [userInput, setUserInput] = useState('');
  const completionRef = useRef<{ index: number; input: string } | undefined>(
    undefined,
  );
  const executorIdRef = useRef(initialExecutions.length - 1);
  const terminalRef = useRef<HTMLDivElement>(null);
  const lastExec = executions.at(-1);
  const query = lastExec?.query;
  const waiting = lastExec?.inProgress === true;

  useKeyMap(
    {
      '*': (event) => {
        if (waiting && !query) {
          return false;
        }

        if (
          !userInput &&
          [' ', 'Enter'].includes(event.key) &&
          (event.target as Element).closest('a, button')
        ) {
          return false;
        }

        if (event.key !== 'Tab') {
          completionRef.current = undefined;
        }

        if (event.key.length === 1) {
          if (event.altKey || event.metaKey || event.ctrlKey) {
            return false;
          }
          setUserInput(
            (input) =>
              input.slice(0, caretIndex) + event.key + input.slice(caretIndex),
          );
          setCaretIndex((index) => index + 1);
        } else if (!event.altKey && !event.ctrlKey && !event.metaKey) {
          return navigate(event);
        } else {
          return false;
        }
      },
      'Control+C': () => {
        // Copies, where it is the shortcut for it
        if (!isMacOs() && getSelection()?.toString()) {
          return false;
        }
        void cancel();
      },
      'CtrlCmd+K': () => {
        if (waiting && !query) {
          return false;
        }
        executionManager.clear();
      },
    },
    active,
  );

  useEffect(() => {
    const terminal = terminalRef.current as HTMLElement;

    const observer = new MutationObserver(() => {
      terminal.scrollTop = terminal.scrollHeight;
    });

    observer.observe(terminal, {
      characterData: true,
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, []);

  async function cancel(): Promise<void> {
    if (waiting) {
      lastExec.inProgress = false;

      if (query) {
        const { hideAnswer, str } = query;

        await loadExecutor(UserQuery, [
          str,
          formatAnswer(userInput, hideAnswer),
        ]);
        delete lastExec.query;

        setUserInput('');
        setCaretIndex(0);
      }
      executionManager.update();
    } else {
      setUserInput('');
      setCaretIndex(0);
      await loadExecutor(Command, [userInput]);
    }
  }

  /** Each call in a row gives the next match of what was typed. */
  async function complete(): Promise<void> {
    const { index, input } = completionRef.current ?? {
      index: 0,
      input: userInput,
    };
    const matches = await suggest(input);

    if (matches.length > 0) {
      const match = matches[index % matches.length];
      completionRef.current = { index: index + 1, input };
      setUserInput(match);
      setCaretIndex(match.length);
    }
  }

  async function exec(str: string): Promise<void> {
    // Removes unnecessary spaces
    const cleanStr = str.split(' ').filter(Boolean).join(' ');

    if (query) {
      setUserInput('');
      setCaretIndex(0);
      await loadExecutor(UserQuery, [
        query.str,
        formatAnswer(str, query.hideAnswer),
      ]);
      delete lastExec.query;

      executionManager.set((execs) => {
        const userQuery = execs.pop() as Execution;
        const currentExec = execs.pop() as Execution;
        return [...execs, userQuery, currentExec];
      });

      query.callback(cleanStr);
      return;
    }

    const args = cleanStr.split(' ');
    const command = args[0];

    if (command.length > 0) {
      let executor: AsyncExecutor | Executor | undefined;

      if (Object.hasOwn(executors, command)) {
        executor = await executors[command](); // Has to be done before any state change
      }

      setUserInput('');
      setCaretIndex(0);

      if (commands[commands.length - 1] !== str) {
        commandManager.push(str);
        setCommandIndex(commands.length + 1);
      } else {
        setCommandIndex(commands.length);
      }

      if (command === 'clear') {
        executionManager.clear();
      } else if (executor !== undefined) {
        await Promise.all([
          loadExecutor(Command, [str]),
          loadExecutor(executor, args.slice(1)),
        ]);
      } else {
        await Promise.all([
          loadExecutor(Command, [str]),
          loadExecutor(BashError, [command]),
        ]);
      }
    } else {
      await loadExecutor(Command, [str]);
    }
  }

  function formatAnswer(str: string, hide: boolean): string {
    return hide ? str.replace(/./g, '*') : str;
  }

  async function loadExecutor(
    executor: AsyncExecutor | Executor,
    args: string[],
  ): Promise<void> {
    const execution: Execution = {
      args,
      executor,
      id: ++executorIdRef.current,
    };

    if (isAsyncExecutor(executor)) {
      const deferred = new Deferred<Error | undefined>();

      execution.inProgress = true;
      execution.releaseHandler = deferred.resolve;
      execution.queryUserHandler = (str, callback, hideAnswer = false) => {
        execution.query = { callback, hideAnswer, str };
        executionManager.update();
      };
      executionManager.push(execution);

      await deferred.promise;
      execution.inProgress = false;
      executionManager.update();
    } else {
      executionManager.push(execution);
    }
  }

  function navigate(event: KeyboardEvent): false | void {
    switch (event.key) {
      case 'ArrowDown':
      case 'Down':
        if (!query && commandIndex < commands.length) {
          const newIndex = commandIndex + 1;
          const newCommand =
            newIndex < commands.length ? commands[newIndex] : '';
          setCommandIndex(newIndex);
          setUserInput(newCommand);
          setCaretIndex(newCommand.length);
        }
        break;

      case 'ArrowLeft':
      case 'Left':
        if (caretIndex > 0) {
          setCaretIndex(caretIndex - 1);
        }
        break;

      case 'ArrowRight':
      case 'Right':
        if (caretIndex < userInput.length) {
          setCaretIndex(caretIndex + 1);
        }
        break;

      case 'ArrowUp':
      case 'Up':
        if (!query && commandIndex > 0) {
          const newIndex = commandIndex - 1;
          const newCommand = commands[newIndex];
          setCommandIndex(newIndex);
          setUserInput(newCommand);
          setCaretIndex(newCommand.length);
        }
        break;

      case 'Backspace':
        if (caretIndex > 0) {
          setUserInput(
            userInput.slice(0, caretIndex - 1) + userInput.slice(caretIndex),
          );
          setCaretIndex(caretIndex - 1);
        }
        break;

      case 'Enter':
        void exec(userInput);
        break;

      case 'Tab':
        if (!query && userInput.length > 0) {
          void complete();
        } else {
          return false;
        }
        break;

      default:
        return false;
    }
  }

  async function suggest(str: string): Promise<string[]> {
    const args = str.trimStart().split(/ +/);
    const [command, arg] = args;

    if (args.length === 1) {
      return ['clear', ...Object.keys(executors)]
        .sort()
        .filter((name) => name.startsWith(command.toLowerCase()));
    }

    if (!Object.hasOwn(executors, command) || args.length > 2) {
      return [];
    }

    const { getSuggestions } = await executors[command]();

    return (getSuggestions?.() ?? [])
      .filter((suggestion) => suggestion.startsWith(arg.toLowerCase()))
      .map((suggestion) => `${command} ${suggestion}`);
  }

  const input = formatAnswer(userInput, query?.hideAnswer === true);
  const editedInput = (
    <>
      {input.slice(0, caretIndex)}
      <span className={classes.caret}>{input[caretIndex] ?? '\u00A0'}</span>
      {input.slice(caretIndex + 1)}
    </>
  );

  return (
    <Window
      active={active}
      className={classes.terminalWindow}
      minHeight={400}
      minWidth={800}
      ref={windowRef}
      title="Terminal"
      titleClassName={classes.terminalTitleBar}
      {...injectedWindowProps}
    >
      <div className={classes.terminal} ref={terminalRef}>
        <div role="log">
          {executions.map(
            ({
              args,
              executor: ExecutorComponent,
              id,
              inProgress,
              queryUserHandler,
              releaseHandler,
            }) =>
              isAsyncExecutor(ExecutorComponent) ? (
                <ExecutorComponent
                  alive={inProgress as boolean}
                  args={args}
                  key={id}
                  onQueryUser={queryUserHandler as () => void}
                  onRelease={releaseHandler as () => void}
                  userInput={userInput}
                />
              ) : (
                <ExecutorComponent args={args} key={id} />
              ),
          )}
        </div>
        <noscript className={classes.error}>
          ✘ failed to run command bin/zsh: JavaScript disabled
        </noscript>
        <div className={classes.userInput}>
          {!waiting && <Command args={[]}>{editedInput}</Command>}
          {query && <UserQuery args={[query.str]}>{editedInput}</UserQuery>}
          {waiting && !query && editedInput}
        </div>
      </div>
    </Window>
  );
};

export default Terminal;

type Execution = {
  args: string[];
  executor: AsyncExecutor | Executor;
  id: number;
  inProgress?: boolean;
  query?: {
    callback: (userInput: string) => void;
    hideAnswer: boolean;
    str: string;
  };
  queryUserHandler?: (
    query: string,
    callback: (userInput: string) => void,
    hideAnswer?: boolean,
  ) => void;
  releaseHandler?: (error: Error | undefined) => void;
};
