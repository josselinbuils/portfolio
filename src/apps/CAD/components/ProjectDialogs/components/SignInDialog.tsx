import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { signIn } from '../../../store/projectActions';
import { Modal } from '../../Modal/Modal';
import modalClasses from '../../Modal/Modal.module.css';
import { useTask } from '../useTask';
import classes from './SignInDialog.module.css';

export type SignInDialogProps = { onClose: () => void };

export const SignInDialog: FunctionComponent<SignInDialogProps> = ({
  onClose,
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
        <p className={modalClasses.note}>
          To save your projects online. Your work stays open.
        </p>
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
          Stay signed in on this computer for 30 days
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
