import cn from 'classnames';
import { type MutableRefObject } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';

import { useList } from '@/platform/hooks/useList';

import { CommandHelp } from '../../components/CommandHelp/CommandHelp';
import { type AsyncExecutor } from '../AsyncExecutor';
import classes from './BuildManager.module.css';
import { type BMError, BuildManagerClient } from './BuildManagerClient';
import { type Log } from './Log';
import { formatLogs } from './utils/formatLogs';
import { hasOption } from './utils/hasOption';

const CODE_UNAUTHORIZED = 401;
const COMMANDS = ['build', 'login', 'logs'] as const;
const DEFAULT_ERROR_MESSAGE = 'An error occurred';

type Command = (typeof COMMANDS)[number];

const authTokenRef: MutableRefObject<string | undefined> = {
  current: undefined,
};

export const BuildManager: AsyncExecutor = ({
  alive,
  args,
  onQueryUser,
  onRelease,
}) => {
  const [errorMessage, setErrorMessage] = useState<string>();
  const [successMessage, setSuccessMessage] = useState<string>();
  const [showHelp, setShowHelp] = useState(false);
  const [bmClient, setBMClient] = useState<BuildManagerClient>();
  const [logs, logManager] = useList<Log>();
  const command = args[0];

  useEffect(() => {
    if (hasOption(args, 'help')) {
      setShowHelp(true);
      onRelease();
      return;
    }

    const errorHandler = (error?: BMError) => {
      if (error?.code === CODE_UNAUTHORIZED) {
        authTokenRef.current = undefined;
      }

      setErrorMessage(error?.message || DEFAULT_ERROR_MESSAGE);
      onRelease();
    };

    switch (command) {
      case 'build': {
        if (args.length === 1) {
          setShowHelp(true);
          onRelease();
          return;
        }

        const client = new BuildManagerClient();

        void client
          .onError(errorHandler)
          .onClose(onRelease)
          .onMessage(async ({ type, value }) => {
            if (type === 'logs') {
              const formattedLogs = await formatLogs(value, classes.stepNumber);
              logManager.push(...formattedLogs);
            }
          })
          .waitUntilReady()
          .then(() =>
            client.send('command', {
              args: args.slice(1),
              authToken: authTokenRef.current,
              command: 'build' satisfies Command,
            }),
          );

        setBMClient(client);
        break;
      }

      case 'login': {
        onQueryUser(
          'password:',
          (password) => {
            const client = new BuildManagerClient();

            void client
              .onError(errorHandler)
              .onClose(onRelease)
              .onMessage(({ type, value }) => {
                if (type === 'authToken') {
                  authTokenRef.current = value;
                } else if (type === 'success') {
                  setSuccessMessage(value);
                  onRelease();
                }
              })
              .waitUntilReady()
              .then(() =>
                client.send('command', {
                  args: [password],
                  command: 'login' satisfies Command,
                }),
              );

            setBMClient(client);
          },
          true,
        );
        break;
      }

      case 'logs': {
        const client = new BuildManagerClient();

        void client
          .onError(errorHandler)
          .onClose(onRelease)
          .onMessage(async ({ type, value: lastLogs }) => {
            if (type !== 'logs') {
              return;
            }
            const follow = hasOption(args, 'follow');
            const formattedLogs = await formatLogs(
              lastLogs,
              classes.stepNumber,
            );

            logManager.push(...formattedLogs);

            if (!follow) {
              onRelease();
            }
          })
          .waitUntilReady()
          .then(() =>
            client.send('command', { command: 'logs' satisfies Command }),
          );

        setBMClient(client);
        break;
      }

      default:
        setShowHelp(true);
        onRelease();
    }
  }, [args, command, logManager, onQueryUser, onRelease]);

  useEffect(() => {
    if (!alive && bmClient) {
      bmClient.stop();
    }
  }, [alive, bmClient]);

  if (errorMessage) {
    return <p className={cn(classes.p, classes.error)}>✘ {errorMessage}</p>;
  }

  if (successMessage) {
    return <p className={cn(classes.p, classes.success)}>✔ {successMessage}</p>;
  }

  if (showHelp) {
    switch (command) {
      case 'build':
        return (
          <CommandHelp
            command="bm build"
            description="Build an application"
            parameters={[
              {
                name: 'options',
                optional: true,
                values: [
                  {
                    description: 'recreate the docker image',
                    value: '-c, --clean',
                  },
                ],
              },
              { name: 'repository' },
            ]}
          />
        );

      case 'logs':
        return (
          <CommandHelp
            command="bm logs"
            description="Display build logs"
            parameters={[
              {
                name: 'options',
                optional: true,
                values: [
                  {
                    description: 'follow the output',
                    value: '-f, --follow',
                  },
                ],
              },
              { name: 'repository' },
            ]}
          />
        );

      default:
        return (
          <CommandHelp
            command="bm"
            description="Build manager"
            parameters={[
              {
                name: 'command',
                values: [
                  { description: 'build an application', value: 'build' },
                  {
                    description: 'gain access to restricted commands',
                    value: 'login',
                  },
                  { description: 'display build logs', value: 'logs' },
                ],
              },
            ]}
          />
        );
    }
  }

  if (logs.length > 0) {
    return (
      <>
        {logs.map(({ data, id }) => (
          <p
            className={classes.p}
            // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- HTML generated by formatLogs, ansi_up escapes the raw logs
            dangerouslySetInnerHTML={{ __html: data }}
            key={id}
          />
        ))}
      </>
    );
  }
  if (command === 'logs' && !alive) {
    return <p className={classes.p}>No log to display</p>;
  }

  return null;
};

BuildManager.async = true;

BuildManager.suggest = (arg: string): string | undefined =>
  COMMANDS.find((command) => command.startsWith(arg));
