import { useEffect, useState } from 'preact/hooks';

import { signIn } from '@/platform/services/session';

import { type AsyncExecutor } from './AsyncExecutor';

/** For the owner of the site. Not in Help, as the visitors have no password. */
export const Login: AsyncExecutor = ({ onQueryUser, onRelease }) => {
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    const answer = async (password: string) => {
      try {
        await signIn(password, true);
        setMessage('Signed in for 30 days, type logout to leave');
      } catch (error) {
        setMessage((error as Error).message);
      }
      onRelease();
    };
    onQueryUser('password:', (password) => void answer(password));
  }, [onQueryUser, onRelease]);

  return message ? <p>{message}</p> : null;
};

Login.async = true;
