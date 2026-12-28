import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type DatasetDescriptor } from '../interfaces/DatasetDescriptor';
import { DatasetList, type DatasetListProps } from './DatasetList/DatasetList';
import classes from './DatasetMenu.module.css';
import { PopoverButton } from './PopoverButton';

export type DatasetMenuProps = Pick<
  DatasetListProps,
  'descriptors' | 'onSelect'
> & {
  name: DatasetDescriptor['name'];
};

/** The name of the open dataset, which opens the list of the others. */
export const DatasetMenu: FunctionComponent<DatasetMenuProps> = ({
  descriptors,
  name,
  onSelect,
}) => (
  <PopoverButton
    button={
      <>
        <strong className={classes.name}>{name}</strong>
        <FontAwesomeIcon className={classes.icon} icon={faChevronDown} />
      </>
    }
    className={classes.menu}
  >
    <DatasetList
      className={classes.list}
      descriptors={descriptors}
      onSelect={onSelect}
    />
  </PopoverButton>
);
