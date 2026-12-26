import { type FunctionComponent } from 'preact';

import { SAMPLES } from '../../../samples/samples';
import { openSample } from '../../../store/actions';
import { Modal } from '../../Modal/Modal';
import classes from './SamplesDialog.module.css';

export type SamplesDialogProps = { onClose: () => void };

export const SamplesDialog: FunctionComponent<SamplesDialogProps> = ({
  onClose,
}) => (
  <Modal onClose={onClose} title="Samples">
    <p>Undo brings your own document back.</p>
    <ul className={classes.samples}>
      {SAMPLES.map((sample) => (
        <li key={sample.name}>
          <button
            className={classes.sample}
            onClick={() => {
              onClose();
              void openSample(sample);
            }}
            type="button"
          >
            <img alt="" height={120} src={sample.picture} width={160} />
            {sample.name}
          </button>
        </li>
      ))}
    </ul>
  </Modal>
);
