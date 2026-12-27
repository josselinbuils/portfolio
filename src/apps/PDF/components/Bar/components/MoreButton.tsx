import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { usePDFApp } from '../../../store/PDFApp';
import { MenuButton } from '../../AppMenu/MenuButton';
import { getMoreItems } from '../helpers/getMoreItems';
import { AboutDialog } from './AboutDialog';

export type MoreButtonProps = { hasZooms: boolean };

export const MoreButton: FunctionComponent<MoreButtonProps> = ({
  hasZooms,
}) => {
  const app = usePDFApp();
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  return (
    <>
      <MenuButton
        getItems={() =>
          getMoreItems(app, { hasZooms, openAbout: () => setIsAboutOpen(true) })
        }
        icon="more"
        label="More"
        side="right"
        width={232}
      />
      {isAboutOpen && <AboutDialog onClose={() => setIsAboutOpen(false)} />}
    </>
  );
};
