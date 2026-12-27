import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faArrowDown } from '@fortawesome/free-solid-svg-icons/faArrowDown';
import { faArrowsDownToLine } from '@fortawesome/free-solid-svg-icons/faArrowsDownToLine';
import { faArrowsUpToLine } from '@fortawesome/free-solid-svg-icons/faArrowsUpToLine';
import { faArrowUp } from '@fortawesome/free-solid-svg-icons/faArrowUp';
import { type FunctionComponent } from 'preact';

import { orderSelected, placeSelected } from '../../../store/objectActions';
import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import { type Box } from '../../../types/Geometry';
import { type ObjectPlace } from '../../../types/PageObject';
import {
  canMove,
  canResize,
  getSelectionFrame,
  hasRatio,
  type Item,
} from '../../../utils/selection';
import { ToolButton } from '../../ToolButton';
import classes from '../Properties.module.css';
import { NumberField } from './NumberField';

export type FramePropertiesProps = { hasOrder?: boolean; items: Item[] };

const FIELDS: { key: keyof Box; label: string; name: string }[] = [
  { key: 'x', label: 'X', name: 'Left' },
  { key: 'y', label: 'Y', name: 'Top' },
  { key: 'width', label: 'W', name: 'Width' },
  { key: 'height', label: 'H', name: 'Height' },
];

const ORDERS: { icon: IconDefinition; label: string; place: ObjectPlace }[] = [
  { icon: faArrowsUpToLine, label: 'Bring to front', place: 'front' },
  { icon: faArrowUp, label: 'Bring forward', place: 'forward' },
  { icon: faArrowDown, label: 'Send backward', place: 'backward' },
  { icon: faArrowsDownToLine, label: 'Send to back', place: 'back' },
];

/** The place on the page, in points, and the order. */
export const FrameProperties: FunctionComponent<FramePropertiesProps> = ({
  hasOrder = false,
  items,
}) => {
  const app = usePDFApp();
  const move = usePDFState((state) => state.move);
  const frame = move?.to ?? getSelectionFrame(items);

  if (!frame || !items.some(canMove)) {
    return null;
  }

  function change(key: keyof Box, value: number): void {
    if (!frame) {
      return;
    }
    const changes: Partial<Box> = { [key]: value };

    if (items.some(hasRatio)) {
      if (key === 'width') {
        changes.height = (frame.height * value) / frame.width;
      } else if (key === 'height') {
        changes.width = (frame.width * value) / frame.height;
      }
    }
    void placeSelected(app, changes);
  }

  return (
    <>
      <div className={classes.grid}>
        {FIELDS.slice(0, items.every(canResize) ? 4 : 2).map(
          ({ key, label, name }) => (
            <NumberField
              key={key}
              label={label}
              min={key === 'width' || key === 'height' ? 1 : undefined}
              name={`${name}, in points`}
              onChange={(value) => change(key, value)}
              value={frame[key]}
            />
          ),
        )}
      </div>
      {hasOrder && (
        <div aria-label="Order" className={classes.row} role="group">
          {ORDERS.map(({ icon, label, place }) => (
            <ToolButton
              icon={icon}
              key={place}
              label={label}
              onClick={() => void orderSelected(app, place)}
            />
          ))}
        </div>
      )}
    </>
  );
};
