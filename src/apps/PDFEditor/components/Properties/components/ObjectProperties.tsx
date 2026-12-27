import { type FunctionComponent } from 'preact';

import {
  deleteSelected,
  replacePicture,
  savePicture,
} from '../../../store/objectActions';
import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import { editSelectedText } from '../../../store/selectionActions';
import { changeTextStyle } from '../../../store/textStyleActions';
import { type Item } from '../../../utils/selection';
import buttonClasses from '../../button.module.css';
import classes from '../Properties.module.css';
import { FrameProperties } from './FrameProperties';
import { TextProperties } from './TextProperties';

export type ObjectPropertiesProps = { items: Item[] };

const POINTS_PER_INCH = 72;

/** Of texts, pictures and drawings of the page. */
export const ObjectProperties: FunctionComponent<ObjectPropertiesProps> = ({
  items,
}) => {
  const app = usePDFApp();
  const textLook = usePDFState((state) => state.textLook);
  const [item] = items;
  const object =
    items.length === 1 && item.type === 'objects' ? item.object : undefined;

  return (
    <>
      {object?.type === 'text' && textLook && (
        <>
          {'error' in textLook ? (
            <p className={classes.error}>{textLook.error}</p>
          ) : (
            <TextProperties
              hasOriginalFont={!textLook.canBreak}
              onChange={(style) => void changeTextStyle(app, style)}
              style={textLook.style}
            />
          )}
        </>
      )}
      {object?.type === 'picture' && (
        <p>
          {object.pixelWidth} × {object.pixelHeight} px,{' '}
          {Math.round(
            object.pixelWidth / (object.frame.width / POINTS_PER_INCH),
          )}{' '}
          dpi
        </p>
      )}
      <FrameProperties hasOrder items={items} />
      <div className={classes.row}>
        {object?.type === 'text' && textLook && !('error' in textLook) && (
          <button
            className={buttonClasses.button}
            onClick={() => void editSelectedText(app)}
            type="button"
          >
            Edit text
          </button>
        )}
        {object?.type === 'picture' && (
          <>
            <button
              className={buttonClasses.button}
              onClick={() => void replacePicture(app)}
              type="button"
            >
              Replace…
            </button>
            <button
              className={buttonClasses.button}
              onClick={() => void savePicture(app)}
              type="button"
            >
              Save as…
            </button>
          </>
        )}
        <button
          className={buttonClasses.button}
          onClick={() => void deleteSelected(app)}
          type="button"
        >
          Delete
        </button>
      </div>
    </>
  );
};
