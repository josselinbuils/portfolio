import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type ComponentChildren, type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { useSheetStore } from '../../store/useSheetStore';
import classes from './SidePanel.module.css';

export type SidePanelProps = {
  children: ComponentChildren;
  /** Gives the keyboard back to the cells. */
  onDone: () => void;
  title: string;
};

/** Beside the cells, or under them on a phone. */
export const SidePanel: FunctionComponent<SidePanelProps> = ({
  children,
  onDone,
  title,
}) => {
  function close() {
    useSheetStore.setState({ panel: undefined });
    onDone();
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Only Escape, from its fields
    <aside
      aria-label={title}
      className={classes.sidePanel}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          close();
        }
      }}
    >
      <header>
        <h3>{title}</h3>
        <button aria-label="Close" onClick={close} title="Close" type="button">
          <FontAwesomeIcon icon={faXmark} />
        </button>
      </header>
      {children}
    </aside>
  );
};
