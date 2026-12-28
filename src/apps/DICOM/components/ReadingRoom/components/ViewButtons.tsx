import { type FunctionComponent } from 'preact';

import { VIEW_TYPE_LABELS } from '../../../constants';
import { type ViewType } from '../../../interfaces/ViewType';

export type ViewButtonsProps = {
  onSelect: (viewType: ViewType) => void;
  viewType: ViewType;
  viewTypes: ViewType[];
};

export const ViewButtons: FunctionComponent<ViewButtonsProps> = ({
  onSelect,
  viewType,
  viewTypes,
}) =>
  viewTypes.map((type) => (
    <button
      aria-pressed={type === viewType}
      key={type}
      onClick={() => onSelect(type)}
      type="button"
    >
      {VIEW_TYPE_LABELS[type]}
    </button>
  ));
