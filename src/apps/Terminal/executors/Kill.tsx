import { useEffect, useState } from 'preact/hooks';

import { windowManager } from '@/platform/services/windowManager/windowManager';

import { CommandHelp } from '../components/CommandHelp/CommandHelp';
import { BashError } from './BashError/BashError';
import { type Executor } from './Executor';

export const Kill: Executor = ({ args }) => {
  const target = args.join(' ');
  const [instances] = useState(() =>
    windowManager
      .getWindowInstances()
      .filter(({ appDescriptor, id }) =>
        [appDescriptor.name.toLowerCase(), String(id)].includes(
          target.toLowerCase(),
        ),
      ),
  );

  useEffect(
    () => instances.forEach(({ windowRef }) => windowRef.current?.close()),
    [instances],
  );

  if (!target) {
    return (
      <CommandHelp
        command="kill"
        description="Close a window by its number in ps, or all the windows of an application"
        parameters={[{ name: 'number or application' }]}
      />
    );
  }

  return instances.length > 0 ? null : (
    <BashError args={['kill', `${target}: no such window`]} />
  );
};

Kill.getSuggestions = () => [
  ...new Set(
    windowManager
      .getWindowInstances()
      .map(({ appDescriptor }) => appDescriptor.name.toLowerCase())
      .sort(),
  ),
];
