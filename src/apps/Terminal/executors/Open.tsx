import { useEffect, useMemo } from 'preact/hooks';

import { windowManager } from '@/platform/services/windowManager/windowManager';
import {
  getAppDescriptor,
  getAppDescriptors,
} from '@/platform/utils/getAppDescriptors';
import { getAppPath } from '@/platform/utils/getAppPath';

import { CommandHelp } from '../components/CommandHelp/CommandHelp';
import { BashError } from './BashError/BashError';
import { type Executor } from './Executor';

export const Open: Executor = ({ args }) => {
  const [appName = '', ...words] = args;
  const appNames = useMemo(() => Object.keys(getAppDescriptors()), []);
  const appDescriptor = getAppDescriptor(appName);
  const target = words.join(' ');
  const isRefused = target !== '' && !appDescriptor?.acceptsTarget;

  useEffect(() => {
    if (appDescriptor && !isRefused) {
      void windowManager.openApp(appDescriptor, {
        path: getAppPath(appDescriptor, target),
      });
    }
  }, [appDescriptor, isRefused, target]);

  if (appDescriptor) {
    return isRefused ? (
      <BashError
        args={['open', `${appDescriptor.name} cannot open ${target}`]}
      />
    ) : null;
  }

  return (
    <CommandHelp
      command="open"
      description="Open an application, minitel on a subreddit, a site or words to search"
      parameters={[
        {
          name: 'application',
          values: appNames.map((name) => ({ value: name })),
        },
        { name: 'what to open', optional: true },
      ]}
    />
  );
};

Open.getSuggestions = () => Object.keys(getAppDescriptors());
