import { type FunctionComponent } from 'preact';

import { type TextLook, usePDFApp } from '../../../store/PDFApp';
import { changeTextStyle } from '../../../store/textStyleActions';
import classes from '../Properties.module.css';
import { TextProperties } from './TextProperties';

export type SelectedTextPropertiesProps = { textLook: TextLook };

export const SelectedTextProperties: FunctionComponent<
  SelectedTextPropertiesProps
> = ({ textLook }) => {
  const app = usePDFApp();

  return 'error' in textLook ? (
    <p className={classes.error}>{textLook.error}</p>
  ) : (
    <TextProperties
      fontName={textLook.fontName}
      hasOriginalFont={!textLook.canBreak}
      onChange={(style) => void changeTextStyle(app, style)}
      style={textLook.style}
    />
  );
};
