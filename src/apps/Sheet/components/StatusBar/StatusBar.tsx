import { type FunctionComponent } from 'preact';

import { formatValue } from '../../formats/formatValue';
import { getActiveStyle } from '../../store/cellActions';
import { useSheetStore } from '../../store/useSheetStore';
import { isDateFormat } from '../../store/utils/isDateFormat';
import { ZoomField } from './components/ZoomField';
import { useSelectionStats } from './hooks/useSelectionStats';
import classes from './StatusBar.module.css';

export type StatusBarProps = {
  onDone: () => void;
  title: string;
};

const NUMBER_LENGTH_MAX = 14;

export const StatusBar: FunctionComponent<StatusBarProps> = ({
  onDone,
  title,
}) => {
  const format = useSheetStore((state) => getActiveStyle(state).format);
  const isBusy = useSheetStore((state) => state.isBusy);
  const stats = useSelectionStats();

  function show(value: number): string {
    return formatValue(value, isDateFormat(format) ? 'General' : format, {
      maxLength: NUMBER_LENGTH_MAX,
      usesDates1904: false,
    }).text;
  }

  return (
    <footer className={classes.statusBar}>
      <span className={classes.title}>{isBusy ? 'Opening…' : title}</span>
      {stats && stats.numberCount > 0 && (
        <>
          <span>
            Sum <strong>{show(stats.sum)}</strong>
          </span>
          <span>
            Average <strong>{show(stats.sum / stats.numberCount)}</strong>
          </span>
        </>
      )}
      {stats && (
        <span>
          Count <strong>{stats.count}</strong>
        </span>
      )}
      <ZoomField onDone={onDone} />
    </footer>
  );
};
