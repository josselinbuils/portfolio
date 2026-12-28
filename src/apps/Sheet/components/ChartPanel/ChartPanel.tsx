import { type ComponentChildren, type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import {
  createSeries,
  getCellsText,
  getChartCells,
  parseCells,
} from '../../charts/chartCells';
import {
  getKind,
  getOtherKind,
  setKind,
  setLegend,
  setSeries,
  setTitle,
} from '../../charts/editChart';
import { getReader } from '../../charts/getReader';
import {
  type ChartKind,
  LEGEND_POSITIONS,
  type LegendPosition,
} from '../../charts/helpers/chartXml';
import { getChartTitle } from '../../charts/helpers/texts';
import { readChart } from '../../charts/readChart';
import { getActiveSheet } from '../../store/documentActions';
import {
  getSelectedObject,
  removeObject,
  updateChart,
} from '../../store/objectActions';
import { useSheetStore } from '../../store/useSheetStore';
import { SidePanel } from '../SidePanel/SidePanel';
import classes from './ChartPanel.module.css';
import { TextField } from './components/TextField';

export type ChartPanelProps = {
  onDone: () => void;
};

const KINDS = toOptions([
  'Column',
  'Stacked column',
  '100% stacked column',
  'Bar',
  'Stacked bar',
  '100% stacked bar',
  'Line',
  'Stacked line',
  'Area',
  'Stacked area',
  '100% stacked area',
  'Pie',
  'Doughnut',
  'Scatter',
] satisfies ChartKind[]);
const LEGENDS = toOptions(Object.keys(LEGEND_POSITIONS));

/** Options of the selected chart. */
export const ChartPanel: FunctionComponent<ChartPanelProps> = ({ onDone }) => {
  const object = useSheetStore(getSelectedObject);
  const sheet = useSheetStore(getActiveSheet);
  const workbook = useSheetStore(({ history }) => history.present.workbook);
  const sheetChart = object?.chart;
  const chart = sheetChart && readChart(sheetChart, workbook.theme);

  if (!object || !sheetChart || !chart) {
    return null;
  }
  const cells = getChartCells(workbook, chart);
  const hasTheme = workbook.theme !== undefined;
  const kind = getKind(sheetChart.source);
  const otherKind = getOtherKind(sheetChart.source);
  const legend = Object.keys(LEGEND_POSITIONS).find(
    (name) => name.toLowerCase() === (chart.legend?.position ?? 'none'),
  );

  function changeCells(text: string, isInColumns = cells?.isInColumns) {
    if (!object) {
      return;
    }
    updateChart(object, (source, currentWorkbook, currentSheet) => {
      const newCells = parseCells(
        currentWorkbook,
        currentSheet,
        text,
        isInColumns,
      );

      return setSeries(
        source,
        createSeries(currentWorkbook, newCells, kind ?? 'Column').series,
        hasTheme,
      );
    });
  }

  return (
    <SidePanel onDone={onDone} title="Chart">
      <Field label="Kind">
        <Select
          acceptsOthers
          label="Kind"
          onChange={(value) => {
            updateChart(object, (source) =>
              setKind(source, value as ChartKind, hasTheme),
            );
            onDone();
          }}
          options={KINDS}
          value={
            kind ??
            otherKind ??
            (chart.groups.length > 1 ? 'Combination' : 'Other')
          }
        />
      </Field>
      {!otherKind && (
        <Field label="Cells">
          <TextField
            label="Cells"
            onCommit={changeCells}
            onDone={onDone}
            placeholder="A1:B10"
            value={cells ? getCellsText(cells, sheet) : ''}
          />
        </Field>
      )}
      {!otherKind && cells && (
        <Field label="Series in">
          <Select
            label="Series in"
            onChange={(value) => {
              changeCells(getCellsText(cells, sheet), value === 'Columns');
              onDone();
            }}
            options={toOptions(['Columns', 'Rows'])}
            value={cells.isInColumns ? 'Columns' : 'Rows'}
          />
        </Field>
      )}
      <Field label="Title">
        <TextField
          label="Title"
          onCommit={(text) =>
            updateChart(object, (source) => setTitle(source, text.trim()))
          }
          onDone={onDone}
          placeholder="None"
          value={getChartTitle(getReader(chart, workbook), chart) ?? ''}
        />
      </Field>
      <Field label="Legend">
        <Select
          label="Legend"
          onChange={(value) => {
            updateChart(object, (source) =>
              setLegend(source, value as LegendPosition),
            );
            onDone();
          }}
          options={LEGENDS}
          value={legend ?? 'None'}
        />
      </Field>
      <button
        onClick={() => {
          removeObject(object);
          onDone();
        }}
        type="button"
      >
        Delete chart
      </button>
    </SidePanel>
  );
};

const Field: FunctionComponent<{
  children: ComponentChildren;
  label: string;
}> = ({ children, label }) => (
  <div className={classes.field}>
    <span aria-hidden>{label}</span>
    {children}
  </div>
);

function toOptions(names: readonly string[]) {
  return names.map((name) => ({ label: name, value: name }));
}
