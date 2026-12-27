import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { pickFile } from '@/apps/shared/utils/pickFile';

import { attempt } from '../../store/messages';
import { insertSignature } from '../../store/objectActions';
import { usePDFApp, usePDFState } from '../../store/PDFApp';
import { type Point } from '../../types/Geometry';
import buttonClasses from '../button.module.css';
import { ColorField } from '../ColorField/ColorField';
import { Dialog } from '../Dialog/Dialog';
import { SignaturePad } from './components/SignaturePad';
import {
  createDrawnSignature,
  createTypedSignature,
  SIGNATURE_FONT,
} from './helpers/createSignature';
import { removePaper } from './helpers/removePaper';
import classes from './SignatureDialog.module.css';

const INKS = ['#14213d', '#1d3fa8', '#000000'];

export const SignatureDialog: FunctionComponent = () => {
  const app = usePDFApp();
  const signature = usePDFState((state) => state.signature);
  const [color, setColor] = useState(INKS[0]);
  const [isTyped, setIsTyped] = useState(false);
  const [name, setName] = useState('');
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const isEmpty = isTyped ? name.trim() === '' : strokes.length === 0;

  function close(): void {
    app.setState({ isSigning: false });
  }

  async function insert(
    create: () => Promise<Blob | undefined>,
  ): Promise<void> {
    await attempt(app, async () => {
      const picture = await create();

      if (picture) {
        close();
        await insertSignature(app, picture);
      }
    });
  }

  return (
    <Dialog label="Signature" onClose={close}>
      <form
        className={classes.signature}
        onSubmit={(event) => {
          event.preventDefault();
          void insert(async () =>
            isTyped
              ? createTypedSignature(name.trim(), color)
              : createDrawnSignature(strokes, color),
          );
        }}
      >
        <div className={classes.row}>
          {[false, true].map((value) => (
            <label key={String(value)}>
              <input
                checked={isTyped === value}
                name="signature"
                onChange={() => setIsTyped(value)}
                type="radio"
              />
              {value ? 'Type' : 'Draw'}
            </label>
          ))}
          <ColorField
            colors={INKS}
            label="Ink"
            onChange={setColor}
            value={color}
          />
        </div>
        {isTyped ? (
          <input
            aria-label="Your name"
            className={cn(classes.pad, classes.typed)}
            onInput={({ currentTarget }) => setName(currentTarget.value)}
            placeholder="Your name"
            style={{ color, fontFamily: SIGNATURE_FONT }}
            type="text"
            value={name}
          />
        ) : (
          <SignaturePad color={color} onChange={setStrokes} strokes={strokes} />
        )}
        <p className={classes.note}>
          It is a picture of your signature, not a certificate.
        </p>
        <div className={classes.row}>
          <button
            className={buttonClasses.button}
            onClick={() =>
              void insert(async () => {
                const file = await pickFile('image/*');
                return file && removePaper(file);
              })
            }
            type="button"
          >
            Use a picture…
          </button>
          {signature && (
            <button
              className={buttonClasses.button}
              onClick={() => void insert(() => Promise.resolve(signature))}
              type="button"
            >
              Use the last one
            </button>
          )}
          <button
            className={cn(buttonClasses.button, classes.end)}
            disabled={isEmpty}
            onClick={() => {
              setName('');
              setStrokes([]);
            }}
            type="button"
          >
            Clear
          </button>
          <button
            className={cn(buttonClasses.button, buttonClasses.main)}
            disabled={isEmpty}
            type="submit"
          >
            Insert
          </button>
        </div>
      </form>
    </Dialog>
  );
};
