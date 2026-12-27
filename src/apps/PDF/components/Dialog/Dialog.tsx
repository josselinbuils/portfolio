import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import classes from './Dialog.module.css';

export type DialogProps = {
  /** From the bottom of a phone, on its whole width. */
  isSheet?: boolean;
  label: string;
  onClose: () => void;
};

export const Dialog: FunctionComponent<DialogProps> = ({
  children,
  isSheet = false,
  label,
  onClose,
}) => (
  <dialog
    aria-label={label}
    className={cn(classes.dialog, { [classes.sheet]: isSheet })}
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
