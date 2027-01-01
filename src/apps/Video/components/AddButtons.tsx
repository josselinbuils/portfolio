import {
  faFont,
  faMusic,
  faPhotoFilm,
} from '@fortawesome/free-solid-svg-icons';
import { type FunctionComponent } from 'preact';

import { pickAndAdd } from '../store/fileActions';
import { addText, select } from '../store/filmActions';
import { useFilm, useVideoApp } from '../store/VideoApp';
import { ToolButton } from './ToolButton';

export const AddButtons: FunctionComponent = () => {
  const app = useVideoApp();
  const hasMusic = useFilm(({ music }) => music !== undefined);

  return (
    <>
      <ToolButton
        icon={faPhotoFilm}
        label="Add video"
        onClick={() => void pickAndAdd(app)}
        title="Add videos or pictures"
      />
      <ToolButton
        icon={faFont}
        label="Add text"
        onClick={() => addText(app)}
        title="Add a text (T)"
      />
      <ToolButton
        icon={faMusic}
        label={hasMusic ? 'Music' : 'Add music'}
        onClick={() =>
          hasMusic
            ? select(app, { kind: 'music' })
            : void pickAndAdd(app, ['audio'])
        }
      />
    </>
  );
};
