import { faPlusSquare } from '@fortawesome/free-regular-svg-icons/faPlusSquare';
import { faLongArrowAltRight } from '@fortawesome/free-solid-svg-icons/faLongArrowAltRight';
import { faTrashAlt } from '@fortawesome/free-solid-svg-icons/faTrashAlt';
import { type FunctionComponent } from 'preact';

import { type LUTComponent } from '@/apps/DICOMViewer/interfaces/LUTComponent';
import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { ColorPicker } from './ColorPicker/ColorPicker';
import classes from './LUTComponentList.module.css';

export type LUTComponentListProps = {
  lutComponents: LUTComponent[];
  onLUTComponentAdd: () => void;
  onLUTComponentColorChange: (componentId: string, color: number[]) => void;
  onLUTComponentDelete: (componentId: string) => void;
};

export const LUTComponentList: FunctionComponent<LUTComponentListProps> = ({
  lutComponents,
  onLUTComponentAdd,
  onLUTComponentColorChange,
  onLUTComponentDelete,
}) => (
  <ul className={classes.container}>
    {lutComponents.map(({ color, end, id, start }) => (
      <li key={id}>
        <ColorPicker
          color={color}
          onColorChange={(newColor) => onLUTComponentColorChange(id, newColor)}
        />
        <span className={classes.colorWindow}>
          {formatNumber(start)} <FontAwesomeIcon icon={faLongArrowAltRight} />{' '}
          {formatNumber(end)}
        </span>
        <FontAwesomeIcon
          className={classes.trashIcon}
          icon={faTrashAlt}
          onClick={() => onLUTComponentDelete(id)}
        />
      </li>
    ))}
    <li>
      <FontAwesomeIcon
        className={classes.addIcon}
        icon={faPlusSquare}
        onClick={onLUTComponentAdd}
      />
    </li>
  </ul>
);

function formatNumber(num: number): string {
  return `00${num}`.slice(-3);
}
