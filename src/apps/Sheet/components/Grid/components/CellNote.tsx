import { type FunctionComponent, type RefObject } from 'preact';

import { getAddress } from '../../../formulas/addresses';
import { getValue, isOutdated } from '../../../store/calculator';
import { getCell } from '../../../store/utils/cells';
import { type Position, type Sheet } from '../../../types/Workbook';
import classes from '../Grid.module.css';

export type CellNoteProps = {
  noteRef: RefObject<HTMLDivElement | null>;
  position: Position;
  sheet: Sheet;
};

const ERROR_NOTES: Partial<Record<string, string>> = {
  '#DIV/0!': 'This formula divides by zero or by an empty cell.',
  '#N/A': 'This formula did not find the value that it looks for.',
  '#NAME?': 'This formula has a name or a function that does not exist.',
  '#REF!':
    'This formula needs cells that do not exist, or depends on its own result.',
  '#SPILL!': 'The cells that this formula has to fill are not empty.',
  '#VALUE!': 'This formula has a value of the wrong type.',
};

/** Comment and link of the active cell, and what is wrong with its formula. */
export const CellNote: FunctionComponent<CellNoteProps> = ({
  noteRef,
  position,
  sheet,
}) => {
  const address = getAddress(position);
  const comment = sheet.comments.get(address)?.text;
  const link = sheet.links.get(address)?.page;
  const isLinkSafe = link !== undefined && /^(?:https?|mailto):/i.test(link);
  const isValueOld = isOutdated(sheet.id, position);
  const value =
    getCell(sheet, position)?.formula !== undefined &&
    getValue(sheet.id, position);
  const errorNote =
    typeof value === 'object' ? ERROR_NOTES[value.error] : undefined;

  if (comment === undefined && !isLinkSafe && !isValueOld && !errorNote) {
    return null;
  }
  return (
    <div className={classes.note} ref={noteRef}>
      {comment !== undefined && <p>{comment}</p>}
      {isLinkSafe && (
        <a href={link} rel="noreferrer" target="_blank">
          {link}
        </a>
      )}
      {errorNote && <p>{errorNote}</p>}
      {isValueOld && (
        <p>
          This app cannot calculate this formula: its value is the one of the
          file.
        </p>
      )}
    </div>
  );
};
