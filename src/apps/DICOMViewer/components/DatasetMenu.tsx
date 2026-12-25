import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type DatasetDescriptor } from '../interfaces/DatasetDescriptor';
import { Button } from './Button';
import { DatasetList, type DatasetListProps } from './DatasetList/DatasetList';
import classes from './DatasetMenu.module.css';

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
}) => {
  const listId = useId();

  return (
    <>
      <Button className={classes.button} popovertarget={listId}>
        <strong>{name}</strong>
        <FontAwesomeIcon icon={faChevronDown} />
      </Button>
      <div className={classes.menu} id={listId} popover="auto">
        <DatasetList
          className={classes.list}
          descriptors={descriptors}
          onSelect={onSelect}
        />
      </div>
    </>
  );
};
