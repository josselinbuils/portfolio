import { type FunctionComponent } from 'preact';

import classes from './Dialog.module.css';

export type DialogProps = { label: string; onClose: () => void };

export const Dialog: FunctionComponent<DialogProps> = ({
  children,
  label,
  onClose,
}) => (
  <dialog
    aria-label={label}
    className={classes.dialog}
    closedby="any"
    onClose={onClose}
    // The keys are not shortcuts here
    onKeyDown={(event) => event.stopPropagation()}
    ref={showModal}
  >
    <div className={classes.content}>{children}</div>
  </dialog>
);

function showModal(dialog: HTMLDialogElement | null): void {
  dialog?.showModal();
}
