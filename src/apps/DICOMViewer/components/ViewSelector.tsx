import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { type PropsWithChildren } from 'preact/compat';

import { VIEW_TYPE_LABELS } from '../constants';
import { type ViewType } from '../interfaces/ViewType';
import classes from './ViewSelector.module.css';

export type ViewSelectorProps = PropsWithChildren<{
  className?: string;
  onSelect: (viewType: ViewType) => void;
  viewType: ViewType;
  viewTypes: ViewType[];
}>;

export const ViewSelector: FunctionComponent<ViewSelectorProps> = ({
  children,
  className,
  onSelect,
  viewType,
  viewTypes,
}) => (
  <div className={cn(classes.viewSelector, className)}>
    {viewTypes.map((type) => (
      <button
        aria-pressed={type === viewType}
        disabled={type === 'oblique'}
        key={type}
        onClick={() => onSelect(type)}
        type="button"
      >
        {VIEW_TYPE_LABELS[type]}
      </button>
    ))}
    {children}
  </div>
);
