import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { type PivotDefinition } from '../../../types/PivotTable';
import classes from '../PivotPanel.module.css';
import { CheckOption } from './CheckOption';

export type LayoutFieldsProps = {
  definition: PivotDefinition;
  onChange: (change: Partial<PivotDefinition>) => void;
};

const LAYOUTS: Record<PivotDefinition['layout'], string> = {
  compact: 'Compact',
  outline: 'Outline',
  tabular: 'Tabular',
};
const LAYOUT_OPTIONS = Object.entries(LAYOUTS).map(([value, label]) => ({
  label,
  value,
}));

/** How the groups are shown, and the grand totals that the table can have. */
export const LayoutFields: FunctionComponent<LayoutFieldsProps> = ({
  definition: { columns, hasGrandColumn, hasGrandRow, layout, rows },
  onChange,
}) => (
  <section aria-label="Layout">
    <h4>Layout</h4>
    <Select
      label="Layout"
      onChange={(value) =>
        onChange({ layout: value as PivotDefinition['layout'] })
      }
      options={LAYOUT_OPTIONS}
      value={layout}
    />
    <div className={classes.totals}>
      {rows.length > 0 && (
        <CheckOption
          isChecked={hasGrandRow}
          label="Total row"
          onToggle={() => onChange({ hasGrandRow: !hasGrandRow })}
        />
      )}
      {columns.length > 0 && (
        <CheckOption
          isChecked={hasGrandColumn}
          label="Total column"
          onToggle={() => onChange({ hasGrandColumn: !hasGrandColumn })}
        />
      )}
    </div>
  </section>
);
