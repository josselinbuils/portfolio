import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { cancelOpening, openWithPassword } from '../../store/fileActions';
import { usePDFApp, usePDFState } from '../../store/PDFApp';
import buttonClasses from '../button.module.css';
import fieldClasses from '../field.module.css';
import classes from './PasswordForm.module.css';

export const PasswordForm: FunctionComponent = () => {
  const app = usePDFApp();
  const lockedFile = usePDFState((state) => state.lockedFile);
  const [password, setPassword] = useState('');
  const fieldId = `${app.htmlId}-password`;
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  return (
    <form
      className={classes.passwordForm}
      onSubmit={(event) => {
        event.preventDefault();
        void openWithPassword(app, password);
      }}
    >
      <label htmlFor={fieldId}>
        {lockedFile?.name} is protected by a password.
      </label>
      <div className={classes.row}>
        <input
          aria-invalid={lockedFile?.isWrong}
          autoComplete="off"
          className={fieldClasses.field}
          id={fieldId}
          onInput={({ currentTarget }) => setPassword(currentTarget.value)}
          ref={inputRef}
          type="password"
          value={password}
        />
        <button
          className={cn(buttonClasses.button, buttonClasses.main)}
          type="submit"
        >
          Open
        </button>
        <button
          className={buttonClasses.button}
          onClick={() => cancelOpening(app)}
          type="button"
        >
          Cancel
        </button>
      </div>
      {lockedFile?.isWrong && (
        <p role="alert">This password does not open the file.</p>
      )}
    </form>
  );
};
