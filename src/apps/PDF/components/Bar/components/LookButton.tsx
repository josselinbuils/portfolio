import { type FunctionComponent } from 'preact';

import { usePDFState } from '../../../store/PDFApp';
import { getLookColor } from '../../../utils/getLook';
import { Properties } from '../../Properties/Properties';
import classes from './LookButton.module.css';
import { PopoverButton } from './PopoverButton';

/** For the drawings and the marks. Shows the color of the selected one, or of the next one. */
export const LookButton: FunctionComponent = () => {
  const color = usePDFState(getLookColor);

  return (
    <PopoverButton
      content={<Properties part="look" />}
      hasChevron
      label="Line and fill"
      name="look"
    >
      <span className={classes.ring} style={{ borderColor: color }} />
    </PopoverButton>
  );
};
