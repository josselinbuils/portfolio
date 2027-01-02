import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { Modal } from '@/platform/components/Modal/Modal';
import modalClasses from '@/platform/components/Modal/Modal.module.css';
import { useTask } from '@/platform/hooks/useTask';

import { useCADStore } from '../../../store/useCADStore';
import { Switch } from '../../Switch/Switch';
import classes from './NameDialog.module.css';

export type NameDialogProps = {
  action: string;
  /** Shows the picture that the project is about to have. */
  hasPicture?: boolean;
  hasSampleSwitch?: boolean;
  name: string;
  onClose: () => void;
  onSubmit: (name: string, isSample: boolean) => Promise<void>;
  title: string;
};

const MAX_NAME_LENGTH = 80;

export const NameDialog: FunctionComponent<NameDialogProps> = ({
  action,
  hasPicture = false,
  hasSampleSwitch = false,
  name,
  onClose,
  onSubmit,
  title,
}) => {
  const [newName, setNewName] = useState(name);
  const [isSample, setIsSample] = useState(false);
  const [picture, setPicture] = useState<string>();
  const { error, isRunning, run } = useTask();

  useEffect(() => {
    if (!hasPicture) {
      return;
    }
    let url: string | undefined;
    let isClosed = false;

    void useCADStore
      .getState()
      .scene?.takePicture()
      .then((blob) => {
        if (blob && !isClosed) {
          url = URL.createObjectURL(blob);
          setPicture(url);
        }
      });

    return () => {
      isClosed = true;

      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [hasPicture]);

  return (
    <Modal onClose={onClose} title={title} width={38}>
      <form
        className={modalClasses.form}
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => onSubmit(newName.trim(), isSample));
        }}
      >
        {picture && <img alt="" className={classes.picture} src={picture} />}
        <label className={modalClasses.field}>
          Name
          <input
            maxLength={MAX_NAME_LENGTH}
            onInput={({ currentTarget }) => setNewName(currentTarget.value)}
            ref={selectText}
            value={newName}
          />
        </label>
        {hasSampleSwitch && (
          <div className={classes.sample}>
            <span>
              Use as a sample
              <br />
              <span className={modalClasses.note}>
                {isSample
                  ? 'Visitors see it in Samples'
                  : 'Only you can open it'}
              </span>
            </span>
            <Switch
              isOn={isSample}
              label="Use as a sample"
              onChange={setIsSample}
            />
          </div>
        )}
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
            disabled={isRunning || newName.trim() === ''}
            type="submit"
          >
            {action}
          </button>
        </div>
      </form>
    </Modal>
  );
};

function selectText(input: HTMLInputElement | null): void {
  input?.select();
}
