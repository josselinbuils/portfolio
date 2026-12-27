import { type FunctionComponent } from 'preact';

import { isKnownPivot } from '../../pivots/areas';
import { removePivot } from '../../store/pivotActions';
import { type PivotTable } from '../../types/PivotTable';
import { SidePanel } from '../SidePanel/SidePanel';
import { PivotFields } from './components/PivotFields';
import classes from './PivotPanel.module.css';

export type PivotPanelProps = {
  onDone: () => void;
  pivot: PivotTable;
};

/** Settings of the pivot table of the active cell. */
export const PivotPanel: FunctionComponent<PivotPanelProps> = ({
  onDone,
  pivot,
}) => (
  <SidePanel onDone={onDone} title="Pivot table">
    {isKnownPivot(pivot) ? (
      <PivotFields pivot={pivot} />
    ) : (
      <p className={classes.note}>
        {`This table stays as it is in the file, because it has ${pivot.limit}.`}
      </p>
    )}
    <button
      className={classes.delete}
      onClick={() => {
        removePivot(pivot);
        onDone();
      }}
      type="button"
    >
      Delete the table
    </button>
  </SidePanel>
);
