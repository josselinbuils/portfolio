import { type FunctionComponent } from 'preact';

import { Modal } from '@/platform/components/Modal/Modal';
import modalClasses from '@/platform/components/Modal/Modal.module.css';
import { useTask } from '@/platform/hooks/useTask';

import { openProject, saveAnyway } from '../../../store/projectActions';
import { type UnsentVersion } from '../../../store/useProjectStore';
import { type Project } from '../../../types/Project';
import { formatDate } from '../../../utils/formatDate';

export type ConflictDialogProps = {
  onClose: () => void;
  project: Project;
  unsentVersion: UnsentVersion;
};

export const ConflictDialog: FunctionComponent<ConflictDialogProps> = ({
  onClose,
  project,
  unsentVersion,
}) => {
  const { error, isRunning, run } = useTask();

  return (
    <Modal onClose={onClose} title="Changed on another computer" width={42}>
      <p>
        {project.name} was saved from another computer after you opened it here:{' '}
        {formatDate(project.savedAt, true)}.
      </p>
      <p className={modalClasses.note}>
        If you save yours, the other one stays in the versions. If you open the
        other one, your changes are lost.
      </p>
      {error && (
        <p className={modalClasses.error} role="alert">
          {error}
        </p>
      )}
      <div className={modalClasses.actions}>
        <button
          disabled={isRunning}
          onClick={() =>
            void run(async () => {
              await openProject(project);
              onClose();
            })
          }
          type="button"
        >
          Open the other one
        </button>
        <button
          className={modalClasses.confirm}
          disabled={isRunning}
          onClick={() => {
            onClose();
            void saveAnyway(project, unsentVersion);
          }}
          type="button"
        >
          Save mine
        </button>
      </div>
    </Modal>
  );
};
