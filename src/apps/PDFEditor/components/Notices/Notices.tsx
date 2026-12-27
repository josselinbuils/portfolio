import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { unlockPermissions } from '../../store/fileActions';
import { usePDFApp, usePDFState } from '../../store/PDFApp';
import buttonClasses from '../button.module.css';
import fieldClasses from '../field.module.css';
import { RecognitionNotice } from './components/RecognitionNotice';
import classes from './Notices.module.css';

/** What has to be known about the file before it is changed. */
export const Notices: FunctionComponent = () => {
  const app = usePDFApp();
  const isSigned = usePDFState(({ info }) => info?.isSigned);
  const permissions = usePDFState(({ info }) => info?.permissions);
  const [password, setPassword] = useState('');
  const fieldId = `${app.htmlId}-owner`;
  const isRestricted =
    permissions !== undefined && !Object.values(permissions).every(Boolean);

  return (
    <>
      {isSigned && (
        <p className={classes.notice}>
          Signed document: saving a change makes the signature invalid.
        </p>
      )}
      {isRestricted && (
        <form
          className={classes.notice}
          onSubmit={(event) => {
            event.preventDefault();
            void unlockPermissions(app, password);
          }}
        >
          <label htmlFor={fieldId}>
            {permissions.canEdit
              ? 'The author does not allow everything on this file.'
              : 'The author does not allow to change this file.'}
          </label>
          <input
            autoComplete="off"
            className={fieldClasses.field}
            id={fieldId}
            onInput={({ currentTarget }) => setPassword(currentTarget.value)}
            placeholder="Password of the author"
            type="password"
            value={password}
          />
          <button
            className={buttonClasses.button}
            disabled={password === ''}
            type="submit"
          >
            Unlock
          </button>
        </form>
      )}
      <RecognitionNotice />
    </>
  );
};
