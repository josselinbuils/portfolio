import { useEffect, useState } from 'preact/hooks';

import { signOut } from '@/platform/services/session';

import { type AsyncExecutor } from './AsyncExecutor';

export const Logout: AsyncExecutor = ({ onRelease }) => {
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    const leave = async () => {
      try {
        await signOut();
        setMessage('Signed out');
      } catch (error) {
        setMessage((error as Error).message);
      }
      onRelease();
    };
    void leave();
  }, [onRelease]);

  return message ? <p>{message}</p> : null;
};

Logout.async = true;
