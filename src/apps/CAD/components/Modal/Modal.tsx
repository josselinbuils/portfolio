import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from './Modal.module.css';

export type ModalProps = {
  onClose: () => void;
  title: string;
  /** In rem. */
  width?: number;
};

export const Modal: FunctionComponent<ModalProps> = ({
  children,
  onClose,
  title,
  width = 64,
}) => {
  const titleId = useId();

  return (
    <dialog
      aria-labelledby={titleId}
      className={classes.dialog}
      closedby="any"
      onClose={onClose}
      // The keys are not shortcuts here
      onKeyDown={(event) => event.stopPropagation()}
      ref={showModal}
      style={{ width: `${width}rem` }}
    >
      <div className={classes.content}>
        <header className={classes.header}>
          <h2 id={titleId}>{title}</h2>
          <form method="dialog">
            <button aria-label="Close" title="Close (Esc)" type="submit">
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </form>
        </header>
        {children}
      </div>
    </dialog>
  );
};

function showModal(dialog: HTMLDialogElement | null): void {
  dialog?.showModal();
  // Rather than the close button
  dialog?.querySelector<HTMLElement>('input:not([hidden])')?.focus();
}
