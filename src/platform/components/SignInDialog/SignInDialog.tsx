import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { Modal } from '@/platform/components/Modal/Modal';
import modalClasses from '@/platform/components/Modal/Modal.module.css';
import { useTask } from '@/platform/hooks/useTask';

import classes from './SignInDialog.module.css';

export type SignInDialogProps = {
  note: string;
  onClose: () => void;
  signIn: (password: string, isRemembered: boolean) => Promise<unknown>;
};

export const SignInDialog: FunctionComponent<SignInDialogProps> = ({
  note,
  onClose,
  signIn,
}) => {
  const [isRemembered, setIsRemembered] = useState(true);
  const [password, setPassword] = useState('');
  const { error, isRunning, run } = useTask();

  return (
    <Modal onClose={onClose} title="Sign in" width={38}>
      <form
        className={modalClasses.form}
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => signIn(password, isRemembered));
        }}
      >
        <p className={modalClasses.note}>{note}</p>
        {/* The password managers keep the password with a name */}
        <input
          autoComplete="username"
          hidden
          name="username"
          readOnly
          value="CAD"
        />
        <label className={modalClasses.field}>
          Password
          <input
            autoComplete="current-password"
            name="password"
            onInput={({ currentTarget }) => setPassword(currentTarget.value)}
            type="password"
            value={password}
          />
        </label>
        <label className={classes.remember}>
          <input
            checked={isRemembered}
            onChange={({ currentTarget }) =>
              setIsRemembered(currentTarget.checked)
            }
            type="checkbox"
          />
          Stay signed in on this computer
        </label>
        {error && (
          <p className={modalClasses.error} role="alert">
            {error}
          </p>
        )}
        <div className={modalClasses.actions}>
          <button onClick={onClose} type="button">
            Cancel
          </button>
          <button
            className={modalClasses.confirm}
            disabled={isRunning || password === ''}
            type="submit"
          >
            {isRunning ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
