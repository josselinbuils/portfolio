import { type FunctionComponent } from 'preact';

import { type KnownPivot } from '../../../pivots/areas';
import { showError } from '../../../store/documentActions';
import { changePivotSource } from '../../../store/pivotActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getSourceText, readSourceText } from '../helpers/sourceText';
import { TextSetting } from './TextSetting';

export type SourceFieldProps = { pivot: KnownPivot };

/** Address of what the pivot table reads. */
export const SourceField: FunctionComponent<SourceFieldProps> = ({ pivot }) => {
  const { source } = pivot.definition;
  const workbook = useSheetStore((state) => state.history.present.workbook);

  return (
    <TextSetting
      label="Source"
      onChange={(text) => {
        try {
          changePivotSource(pivot, readSourceText(text, source, workbook));
        } catch (error) {
          showError(error);
        }
      }}
      title="Cells or table, with the names of the columns in the first row"
      value={getSourceText(source, workbook)}
    />
  );
};
