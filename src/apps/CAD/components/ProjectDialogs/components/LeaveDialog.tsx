import { type FunctionComponent } from 'preact';

import { getCurrentProject, saveProject } from '../../../store/projectActions';
import { Modal } from '../../Modal/Modal';
import modalClasses from '../../Modal/Modal.module.css';

export type LeaveDialogProps = { next: () => unknown; onClose: () => void };

export const LeaveDialog: FunctionComponent<LeaveDialogProps> = ({
  next,
  onClose,
}) => (
  <Modal onClose={onClose} title="Save your changes?" width={42}>
    <p>
      {getCurrentProject()?.name ?? 'This project'} has changes that are not
      saved.
    </p>
    <div className={modalClasses.actions}>
      <button onClick={onClose} type="button">
        Cancel
      </button>
      <button
        onClick={() => {
          onClose();
          void next();
        }}
        type="button"
      >
        Don’t save
      </button>
      <button
        autofocus
        className={modalClasses.confirm}
        onClick={() => {
          onClose();
          void saveProject(next);
        }}
        type="button"
      >
        Save
      </button>
    </div>
  </Modal>
);
