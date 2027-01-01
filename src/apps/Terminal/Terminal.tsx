import { Deferred } from '@josselinbuils/utils/Deferred';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'preact/hooks';

import { ButtonLink } from '@/platform/components/ButtonLink/ButtonLink';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useList } from '@/platform/hooks/useList';
import { useSessionStore } from '@/platform/services/session';
import { isMacOs } from '@/platform/utils/keys';

import { About } from './executors/About/About';
import { type AsyncExecutor, isAsyncExecutor } from './executors/AsyncExecutor';
import { BashError } from './executors/BashError/BashError';
import { Command } from './executors/Command/Command';
import { type Executor } from './executors/Executor';
import { UserQuery } from './executors/UserQuery';
import { getCoveredHeight } from './helpers/getCoveredHeight';
import classes from './Terminal.module.css';

const executors: Record<string, () => Promise<AsyncExecutor | Executor>> = {
  about: () => Promise.resolve(About),
  bm: async () =>
    (await import('./executors/BuildManager/BuildManager')).BuildManager,
  help: async () => (await import('./executors/Help')).Help,
  kill: async () => (await import('./executors/Kill')).Kill,
  login: async () => (await import('./executors/Login')).Login,
  logout: async () => (await import('./executors/Logout')).Logout,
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

/** The visitors are not told about them. */
const OWNER_COMMANDS = ['login', 'logout'];

/** Of what Command writes before its text. */
const PROMPT_LENGTH = 4;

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
  const completionRef = useRef<{
    index: number;
    input: string;
    match: string;
  }>(undefined);
  const executorIdRef = useRef(initialExecutions.length - 1);
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const terminalRef = useRef<HTMLDivElement>(null);
  const lastExec = executions.at(-1);
  const query = lastExec?.query;
  const hasQuery = query !== undefined;
  const waiting = lastExec?.inProgress === true;

  const readInput = useCallback(() => {
    const input = inputRef.current as HTMLTextAreaElement;
    const { selectionStart, value } = input;

    // A command has a single line, whatever is pasted
    if (value.includes('\n')) {
      input.value = value.replaceAll('\n', ' ');
      input.setSelectionRange(selectionStart, selectionStart);
    }
    setCaretIndex(selectionStart);
    setUserInput(input.value);
  }, []);

  useKeyMap(
    {
      '*': (event) => {
        const { altKey, ctrlKey, key, metaKey, target } = event;

        if (isComposing(event)) {
          return false;
        }

        if (
          (key.length > 1 || key === ' ') &&
          (target as Element).closest('a, button')
        ) {
          return false;
        }
        focusInput();

        return !altKey && !ctrlKey && !metaKey && navigate(key);
      },
      // Leave the printed text selected
      'Alt,Control,Meta,Meta+C,Shift,Shift+Tab': () => false,
      'Control+C': () => {
        const { selectionEnd, selectionStart } =
          inputRef.current as HTMLTextAreaElement;

        // Copies, where it is the shortcut for it
        if (
          !isMacOs() &&
          (selectionEnd > selectionStart || getSelection()?.toString())
        ) {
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
      // Not done by the browsers on macOS
      End: () => moveCaret(userInput.length),
      Home: () => moveCaret(0),
      Tab: ({ target }) => {
        if (target !== inputRef.current || waiting || !userInput) {
          return false;
        }
        void complete();
      },
    },
    active,
  );

  // Before a click that activates the window gives the focus to its target
  useLayoutEffect(() => {
    if (active && !isTouchScreen()) {
      focusInput();
    }
  }, [active]);

  // The field is another one while a password is asked
  useLayoutEffect(() => {
    if (hasQuery) {
      focusInput();
      return focusInput;
    }
  }, [hasQuery]);

  useEffect(() => {
    document.addEventListener('selectionchange', readInput);
    return () => document.removeEventListener('selectionchange', readInput);
  }, [readInput]);

  useEffect(() => {
    const terminal = terminalRef.current as HTMLElement;
    const viewport = window.visualViewport as VisualViewport;

    const scrollToEnd = () => {
      terminal.scrollTop = terminal.scrollHeight;
    };

    const uncover = () => {
      const { bottom } = terminal.getBoundingClientRect();
      const height = getCoveredHeight(bottom, window.innerHeight, viewport);

      terminal.style.paddingBottom =
        height > 0 ? `calc(var(--spacing-4) + ${height}px)` : '';

      if (height > 0) {
        scrollToEnd();
      }
    };

    const observer = new MutationObserver(scrollToEnd);

    observer.observe(terminal, {
      characterData: true,
      childList: true,
      subtree: true,
    });
    viewport.addEventListener('resize', uncover);

    return () => {
      observer.disconnect();
      viewport.removeEventListener('resize', uncover);
    };
  }, []);

  async function cancel(): Promise<void> {
    write('');

    if (waiting) {
      lastExec.inProgress = false;

      if (query) {
        await loadExecutor(UserQuery, [query.str, formatAnswer(userInput)]);
        delete lastExec.query;
      }
      executionManager.update();
    } else {
      await loadExecutor(Command, [userInput]);
    }
  }

  /** Each call in a row gives the next match of what was typed. */
  async function complete(): Promise<void> {
    const { index, input } =
      completionRef.current?.match === userInput
        ? completionRef.current
        : { index: 0, input: userInput };
    const matches = await suggest(input);

    if (matches.length > 0) {
      const match = matches[index % matches.length];
      completionRef.current = { index: index + 1, input, match };
      write(match);
    }
  }

  async function exec(str: string): Promise<void> {
    // Removes unnecessary spaces
    const cleanStr = str.split(' ').filter(Boolean).join(' ');

    if (query) {
      write('');
      await loadExecutor(UserQuery, [query.str, formatAnswer(str)]);
      // oxlint-disable-next-line react-hooks/immutability
      delete lastExec.query;

      executionManager.set((execs) => {
        const userQuery = execs.pop() as Execution;
        const currentExec = execs.pop() as Execution;
        return [...execs, userQuery, currentExec];
      });

      query.callback(str);
      return;
    }

    const args = cleanStr.split(' ');
    const command = args[0];

    if (command.length > 0) {
      let executor: AsyncExecutor | Executor | undefined;

      if (Object.hasOwn(executors, command)) {
        executor = await executors[command](); // Has to be done before any state change
      }

      write('');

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

  function focusInput(): void {
    inputRef.current?.focus({ preventScroll: true });
  }

  function formatAnswer(str: string): string {
    return hasQuery ? str.replace(/./g, '*') : str;
  }

  function handleClick({ target }: MouseEvent): void {
    // It ends a selection
    if (getSelection()?.toString()) {
      return;
    }
    const control = (target as Element).closest('a, button');
    const command = control?.getAttribute('value');

    if (command && !waiting) {
      void exec(command);
    }
    if (!control || (command && !isTouchScreen())) {
      focusInput();
    }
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
      execution.queryUserHandler = (str, callback) => {
        execution.query = { callback, str };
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

  function moveCaret(index: number): void {
    inputRef.current?.setSelectionRange(index, index);
    readInput();
  }

  function navigate(key: string): false | void {
    switch (key) {
      case 'ArrowDown':
      case 'Down':
        if (!waiting && commandIndex < commands.length) {
          const newIndex = commandIndex + 1;
          const newCommand =
            newIndex < commands.length ? commands[newIndex] : '';
          setCommandIndex(newIndex);
          write(newCommand);
        }
        break;

      case 'ArrowUp':
      case 'Up':
        if (!waiting && commandIndex > 0) {
          const newIndex = commandIndex - 1;
          const newCommand = commands[newIndex];
          setCommandIndex(newIndex);
          write(newCommand);
        }
        break;

      case 'Enter':
        if (!waiting || query) {
          void exec(userInput);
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
      const { isSignedIn } = useSessionStore.getState();

      return ['clear', ...Object.keys(executors)]
        .sort()
        .filter(
          (name) =>
            name.startsWith(command.toLowerCase()) &&
            (isSignedIn || !OWNER_COMMANDS.includes(name)),
        );
    }

    if (!Object.hasOwn(executors, command) || args.length > 2) {
      return [];
    }

    const { getSuggestions } = await executors[command]();

    return (getSuggestions?.() ?? [])
      .filter((suggestion) => suggestion.startsWith(arg.toLowerCase()))
      .map((suggestion) => `${command} ${suggestion}`);
  }

  /** Replaces what is typed, with the caret at its end. */
  function write(text: string): void {
    (inputRef.current as HTMLTextAreaElement).value = text;
    moveCaret(text.length);
  }

  const shownInput = formatAnswer(userInput);
  // The whole character, some have two units
  const [caretCharacter = '\u00A0'] = shownInput.slice(caretIndex);
  const editedInput = (
    <>
      {shownInput.slice(0, caretIndex)}
      <span className={classes.caret}>{caretCharacter}</span>
      {shownInput.slice(caretIndex + caretCharacter.length)}
    </>
  );
  let promptLength = PROMPT_LENGTH;

  if (waiting) {
    promptLength = query ? query.str.length + 1 : 0;
  }

  const fieldProps = {
    'aria-label': query?.str ?? 'Command',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    className: classes.field,
    enterkeyhint: 'go',
    onInput: readInput,
    ref: inputRef,
    spellcheck: false,
    style: { textIndent: `${promptLength}ch` },
  } as const;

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
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- The keys go to the field */}
      <div className={classes.terminal} onClick={handleClick} ref={terminalRef}>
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
          {hasQuery ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void exec(userInput);
              }}
            >
              {/* The password managers keep the password with a name */}
              <input
                autoComplete="username"
                hidden
                name="username"
                readOnly
                value="CAD"
              />
              <input
                {...fieldProps}
                autoComplete="current-password"
                name="password"
                type="password"
              />
            </form>
          ) : (
            <textarea {...fieldProps} autoComplete="off" rows={1} />
          )}
          <div aria-hidden className={classes.editedInput}>
            {!waiting && <Command args={[]}>{editedInput}</Command>}
            {query && <UserQuery args={[query.str]}>{editedInput}</UserQuery>}
            {waiting && !query && editedInput}
          </div>
        </div>
        {waiting && !query && (
          <ButtonLink
            aria-label="Stop"
            className={classes.stop}
            onClick={cancel}
          >
            ^C
          </ButtonLink>
        )}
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
    callback: (password: string) => void;
    str: string;
  };
  queryUserHandler?: (
    query: string,
    callback: (password: string) => void,
  ) => void;
  releaseHandler?: (error: Error | undefined) => void;
};

function isComposing(event: KeyboardEvent): boolean {
  // oxlint-disable-next-line typescript/no-deprecated -- Safari says that the composition is over on the key that ends it
  return event.keyCode === 229;
}

/** Where a field with the focus shows a keyboard. */
function isTouchScreen(): boolean {
  return matchMedia('(pointer: coarse)').matches;
}
