import { faLink } from '@fortawesome/free-solid-svg-icons/faLink';
import { type FunctionComponent } from 'preact';

import { openLinkedDocument } from '../../../store/documentActions';
import { hidePopover } from '../helpers/hidePopover';
import classes from '../Toolbar.module.css';
import { PopoverButton } from './PopoverButton';

export type LinkButtonProps = {
  onDone: () => void;
};

export const LinkButton: FunctionComponent<LinkButtonProps> = ({ onDone }) => (
  <PopoverButton icon={faLink} label="Open a link">
    <form
      className={classes.linkForm}
      onSubmit={(event) => {
        const link = new FormData(event.currentTarget).get('link');

        event.preventDefault();

        if (typeof link === 'string' && link.trim()) {
          hidePopover(event.currentTarget);
          onDone();
          void openLinkedDocument(link.trim());
        }
      }}
    >
      <input
        aria-label="Link"
        autoComplete="off"
        name="link"
        onFocus={(event) => event.currentTarget.select()}
        placeholder="Google Sheets, OneDrive or SharePoint link"
        type="url"
      />
      <button className={classes.textButton} type="submit">
        Open
      </button>
    </form>
  </PopoverButton>
);
