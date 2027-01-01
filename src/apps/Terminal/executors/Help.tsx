import { useState } from 'preact/hooks';

import { useSessionStore } from '@/platform/services/session';

import { Definitions } from '../components/Definitions/Definitions';
import { type Executor } from './Executor';

export const Help: Executor = () => {
  const [{ isSignedIn }] = useState(useSessionStore.getState);

  return (
    <Definitions
      areCommands
      definitions={[
        ['about', 'who I am'],
        ['bm', 'build manager'],
        ['clear', 'clear the terminal'],
        ['kill', 'close a window'],
        ...(isSignedIn ? [['logout', 'sign out'] as [string, string]] : []),
        ['open', 'open an application'],
        ['ps', 'list the open windows'],
      ]}
      title="Available commands"
    />
  );
};
