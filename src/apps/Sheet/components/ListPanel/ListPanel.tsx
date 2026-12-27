import { type FunctionComponent } from 'preact';
import { useCallback, useState } from 'preact/hooks';

import { useAutoFocus } from '../../hooks/useAutoFocus';
import { getActiveSheet, getSelection } from '../../store/documentActions';
import { useSheetStore } from '../../store/useSheetStore';
import { getValidation } from '../../store/validations';
import { SidePanel } from '../SidePanel/SidePanel';
import { ListForm } from './components/ListForm';

export type ListPanelProps = {
  onDone: () => void;
};

/** Dropdown list of the selected cells. */
export const ListPanel: FunctionComponent<ListPanelProps> = ({ onDone }) => {
  const contentRef = useAutoFocus<HTMLDivElement>();
  const sheet = useSheetStore(getActiveSheet);
  const { active, ranges } = useSheetStore(getSelection);
  /** The one that is being filled, which no longer follows the selection. */
  const [startedForm, setStartedForm] = useState<{
    key: string;
    sheetId: string;
  }>();
  const [resetCount, setResetCount] = useState(0);
  const key =
    startedForm?.sheetId === sheet.id
      ? startedForm.key
      : JSON.stringify([resetCount, sheet.id, ranges]);
  const reset = useCallback(() => {
    setStartedForm(undefined);
    setResetCount((count) => count + 1);
  }, []);

  return (
    <SidePanel onDone={onDone} title="Dropdown list">
      <div ref={contentRef}>
        <ListForm
          key={key}
          onChange={() => setStartedForm({ key, sheetId: sheet.id })}
          onClose={() => {
            useSheetStore.setState({ panel: undefined });
            onDone();
          }}
          onGone={reset}
          selectedRanges={ranges}
          validation={getValidation(sheet, active)}
        />
      </div>
    </SidePanel>
  );
};
