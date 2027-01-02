import { faLink } from '@fortawesome/free-solid-svg-icons/faLink';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useSessionStore } from '@/platform/services/session';

import { openLinkedDocument } from '../../../store/documentActions';
import {
  forgetLink,
  keepLink,
  loadKeptLinks,
  openKeptLink,
  useKeptLinks,
} from '../../../store/keptLinks';
import { useSheetStore } from '../../../store/useSheetStore';
import { hidePopover } from '../helpers/hidePopover';
import classes from '../Toolbar.module.css';
import { PopoverButton } from './PopoverButton';

export type LinkButtonProps = {
  onDone: () => void;
};

export const LinkButton: FunctionComponent<LinkButtonProps> = ({ onDone }) => {
  const { isSignedIn } = useSessionStore();
  const { links } = useKeptLinks();
  const { link, name } = useSheetStore(({ history }) => history.present);

  useEffect(() => {
    if (isSignedIn) {
      void loadKeptLinks();
    }
  }, [isSignedIn]);

  return (
    <PopoverButton
      icon={faLink}
      label="Open a link"
      onOpen={(popover) => {
        // The keyboard of a phone would hide the list
        if (!isSignedIn || !matchMedia('(pointer: coarse)').matches) {
          popover.querySelector('input')?.focus();
        }
        if (isSignedIn) {
          void loadKeptLinks();
        }
      }}
    >
      <div className={classes.links}>
        <form
          className={classes.linkForm}
          onSubmit={(event) => {
            const typedLink = new FormData(event.currentTarget).get('link');

            event.preventDefault();

            if (typeof typedLink === 'string' && typedLink.trim()) {
              hidePopover(event.currentTarget);
              onDone();
              void openLinkedDocument(typedLink.trim());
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
        {isSignedIn &&
          link !== undefined &&
          !links.some((kept) => kept.link === link) && (
            <button
              className={cn(classes.textButton, classes.keepButton)}
              onClick={() => void keepLink({ link, name })}
              type="button"
            >
              Keep {getTitle(name)}
            </button>
          )}
        {isSignedIn && links.length > 0 && (
          <ul aria-label="Kept sheets" className={classes.keptLinks}>
            {links.map((kept) => (
              <li key={kept.link}>
                <button
                  className={cn(classes.textButton, classes.keptLink)}
                  onClick={({ currentTarget }) => {
                    hidePopover(currentTarget);
                    onDone();
                    void openKeptLink(kept);
                  }}
                  type="button"
                >
                  {getTitle(kept.name)}
                </button>
                <button
                  aria-label={`Forget ${getTitle(kept.name)}`}
                  className={classes.tool}
                  onClick={() => void forgetLink(kept.link)}
                  type="button"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PopoverButton>
  );
};

function getTitle(name: string): string {
  return name.replace(/\.xlsx$/i, '');
}
