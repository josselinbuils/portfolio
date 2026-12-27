import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { getActiveSheet, getSelection } from '../../store/documentActions';
import { useSheetStore } from '../../store/useSheetStore';
import { intersects } from '../../store/utils/ranges';
import { type ConditionalFormat } from '../../types/ConditionalFormat';
import { SidePanel } from '../SidePanel/SidePanel';
import { RuleForm } from './components/RuleForm';
import { RuleList } from './components/RuleList';

export type RulesPanelProps = {
  onDone: () => void;
};

/** Conditional formats of the selected cells. */
export const RulesPanel: FunctionComponent<RulesPanelProps> = ({ onDone }) => {
  const { conditionalFormats, id: sheetId } = useSheetStore(getActiveSheet);
  const { ranges } = useSheetStore(getSelection);
  const formats = conditionalFormats.filter((format) =>
    format.ranges.some((range) =>
      ranges.some((selected) => intersects(range, selected)),
    ),
  );
  /** Without any format for a new one. */
  const [form, setForm] = useState<
    undefined | { format?: ConditionalFormat; sheetId: string }
  >(() => (formats.length === 0 ? { sheetId } : undefined));

  return (
    <SidePanel onDone={onDone} title="Conditional format">
      {form?.sheetId === sheetId ? (
        <RuleForm
          format={form.format}
          onClose={() => setForm(undefined)}
          selectedRanges={ranges}
        />
      ) : (
        <RuleList
          formats={formats}
          onAdd={() => setForm({ sheetId })}
          onEdit={(format) => setForm({ format, sheetId })}
        />
      )}
    </SidePanel>
  );
};
