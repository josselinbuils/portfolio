import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { openSample } from '../../../store/actions';
import { leaveDocument } from '../../../store/projectActions';
import { type Sample } from '../../../types/Project';
import { getSamplePictureUrl, getSamples } from '../../../utils/projectClient';
import { Modal } from '../../Modal/Modal';
import modalClasses from '../../Modal/Modal.module.css';
import { ProjectPicture } from '../../ProjectDialogs/components/ProjectPicture';
import classes from './SamplesDialog.module.css';

export type SamplesDialogProps = { onClose: () => void };

/** The projects that the owner has chosen to show. */
export const SamplesDialog: FunctionComponent<SamplesDialogProps> = ({
  onClose,
}) => {
  const [samples, setSamples] = useState<Sample[]>();
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    getSamples().then(setSamples, () => setHasFailed(true));
  }, []);

  return (
    <Modal onClose={onClose} title="Samples">
      {hasFailed ? (
        <p className={modalClasses.error} role="alert">
          The samples could not be loaded.
        </p>
      ) : (
        <p>Undo brings your own document back.</p>
      )}
      <ul className={classes.samples}>
        {samples?.map((sample) => (
          <li key={sample.id}>
            <button
              className={classes.sample}
              onClick={() => {
                onClose();
                leaveDocument(() => openSample(sample));
              }}
              type="button"
            >
              <ProjectPicture src={getSamplePictureUrl(sample)} />
              {sample.name}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
};
