import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type DatasetDescriptor } from '../../interfaces/DatasetDescriptor';
import classes from './DatasetList.module.css';

export type DatasetListProps = {
  className?: string;
  descriptors: DatasetDescriptor[];
  onSelect: (descriptor: DatasetDescriptor) => void;
};

export const DatasetList: FunctionComponent<DatasetListProps> = ({
  className,
  descriptors,
  onSelect,
}) => (
  <div className={cn(classes.list, className)}>
    {descriptors.map((descriptor) => (
      <button
        className={classes.dataset}
        key={descriptor.name}
        onClick={() => onSelect(descriptor)}
        type="button"
      >
        <span
          className={cn(classes.preview, { [classes.thd]: descriptor.is3D })}
        >
          {descriptor.previewURL && <img alt="" src={descriptor.previewURL} />}
        </span>
        {descriptor.name}
      </button>
    ))}
  </div>
);
