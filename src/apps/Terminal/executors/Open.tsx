import { useEffect, useMemo } from 'preact/hooks';

import { windowManager } from '@/platform/services/windowManager/windowManager';
import {
  getAppDescriptor,
  getAppDescriptors,
} from '@/platform/utils/getAppDescriptors';

import { CommandHelp } from '../components/CommandHelp/CommandHelp';
import { type Executor } from './Executor';

export const Open: Executor = ({ args }) => {
  const appNames = useMemo(() => Object.keys(getAppDescriptors()), []);
  const appDescriptor = getAppDescriptor(args[0] ?? '');
  const exists = appDescriptor !== undefined;

  useEffect(() => {
    if (exists) {
      void windowManager.openApp(appDescriptor);
    }
  }, [appDescriptor, exists]);

  return exists ? null : (
    <CommandHelp
      command="open"
      description="Open an application"
      parameters={[
        {
          name: 'application',
          values: appNames.map((name) => ({ value: name })),
        },
      ]}
    />
  );
};

Open.getSuggestions = () => Object.keys(getAppDescriptors());
