import { useState } from 'preact/hooks';

import { windowManager } from '@/platform/services/windowManager/windowManager';

import { Definitions } from '../components/Definitions/Definitions';
import { type Executor } from './Executor';

export const Ps: Executor = () => {
  // The windows as they are when the command is run
  const [windows] = useState(() =>
    windowManager
      .getWindowInstances()
      .map(({ appDescriptor: { name }, id }): [number, string] => [
        id,
        windowManager.isWindowVisible(id) ? name : `${name} (minimized)`,
      ]),
  );

  return <Definitions definitions={windows} title="Open windows" />;
};
