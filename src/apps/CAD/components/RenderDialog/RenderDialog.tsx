import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
import { faCopy } from '@fortawesome/free-solid-svg-icons/faCopy';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faShareNodes } from '@fortawesome/free-solid-svg-icons/faShareNodes';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Modal } from '@/platform/components/Modal/Modal';
import modalClasses from '@/platform/components/Modal/Modal.module.css';
import { useMediaQuery } from '@/platform/hooks/useMediaQuery';
import { download } from '@/platform/utils/download';

import { getCurrentProject } from '../../store/projectActions';
import { type Scene3D } from '../Viewport/helpers/Scene3D';
import { type Render } from './helpers/Render';
import { type StudioId } from './helpers/studios';
import classes from './RenderDialog.module.css';

const BACKGROUNDS: { id: StudioId; label: string }[] = [
  { id: 'white', label: 'White' },
  { id: 'black', label: 'Black' },
  { id: 'wood', label: 'Wood' },
  { id: 'none', label: 'Transparent' },
];

export type RenderDialogProps = { onClose: () => void; scene: Scene3D };

export const RenderDialog: FunctionComponent<RenderDialogProps> = ({
  onClose,
  scene,
}) => {
  const [error, setError] = useState<string>();
  /** Without what some browsers and graphics cards cannot do. */
  const [isBasic, setIsBasic] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [percentage, setPercentage] = useState(0);
  const [picture, setPicture] = useState<File>();
  const [render, setRender] = useState<Render>();
  const [studioId, setStudioId] = useState<StudioId>('white');
  const containerRef = useRef<HTMLDivElement>(null);
  const isTouched = useMediaQuery('(pointer: coarse)');
  const canShare =
    isTouched &&
    picture !== undefined &&
    'canShare' in navigator &&
    navigator.canShare({ files: [picture] });

  useEffect(() => {
    let isClosed = false;
    let openedRender: Render | undefined;

    function handleFailure(): void {
      if (isClosed) {
        return;
      }
      if (isBasic) {
        setError('The picture could not be made in this browser.');
      } else {
        setIsBasic(true);
      }
    }

    async function open(): Promise<void> {
      try {
        const { Render } = await import('./helpers/Render');
        const newRender = await Render.open(
          containerRef.current!,
          scene,
          isBasic,
          {
            onFail: handleFailure,
            onPicture: (blob) => {
              setIsCopied(false);
              setPicture(
                blob &&
                  new File(
                    [blob],
                    `${getCurrentProject()?.name ?? 'Render'}.png`,
                    { type: blob.type },
                  ),
              );
            },
            onProgress: (progress) => setPercentage(Math.floor(progress * 100)),
          },
        );

        if (isClosed) {
          newRender.dispose();
          return;
        }
        openedRender = newRender;
        setRender(newRender);
      } catch {
        handleFailure();
      }
    }
    void open();

    return () => {
      isClosed = true;
      openedRender?.dispose();
      setRender(undefined);
    };
  }, [isBasic, scene]);

  useEffect(() => {
    void render?.setStudio(studioId);
  }, [render, studioId]);

  async function copy(file: File): Promise<void> {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ [file.type]: file }),
      ]);
      setIsCopied(true);
    } catch {
      setError('The picture could not be copied.');
    }
  }

  return (
    <Modal onClose={onClose} title="Render" width={96}>
      <div className={classes.view}>
        <div
          className={classes.picture}
          ref={containerRef}
          title="Drag to turn the view, scroll to zoom"
        />
        {!picture && !error && (
          <p className={classes.status}>
            {render ? `Rendering ${percentage}%` : 'Preparing…'}
          </p>
        )}
      </div>
      {error && (
        <p className={modalClasses.error} role="alert">
          {error}
        </p>
      )}
      <div className={classes.footer}>
        <div
          aria-label="Background"
          className={classes.backgrounds}
          role="group"
        >
          {BACKGROUNDS.map(({ id, label }) => (
            <button
              aria-pressed={studioId === id}
              key={id}
              onClick={() => setStudioId(id)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <div className={modalClasses.actions}>
          {canShare ? (
            <button
              onClick={() =>
                void navigator.share({ files: [picture] }).catch(() => {
                  // Closed without choosing where to share it
                })
              }
              type="button"
            >
              <FontAwesomeIcon icon={faShareNodes} />
              Share
            </button>
          ) : (
            <button
              disabled={!picture}
              onClick={() => picture && void copy(picture)}
              type="button"
            >
              <FontAwesomeIcon icon={isCopied ? faCheck : faCopy} />
              {isCopied ? 'Copied' : 'Copy'}
            </button>
          )}
          <button
            className={modalClasses.confirm}
            disabled={!picture}
            onClick={() => picture && download(picture.name, picture)}
            type="button"
          >
            <FontAwesomeIcon icon={faDownload} />
            Download
          </button>
        </div>
      </div>
    </Modal>
  );
};
