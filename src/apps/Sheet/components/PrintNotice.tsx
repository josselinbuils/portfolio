import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';

import { CursorDelayedLoader } from '@/platform/components/CursorDelayedLoader/CursorDelayedLoader';

import classes from '../Sheet.module.css';
import { useSheetStore } from '../store/useSheetStore';

/** How far a long printing is, with a way to stop it. */
export const PrintNotice: FunctionComponent = () => {
  const printing = useSheetStore((state) => state.printing);

  // Closing the app stops the printing too
  useEffect(() => () => useSheetStore.getState().printing?.stop(), []);

  if (!printing) {
    return null;
  }
  const { page, pageCount, stop } = printing;
  const label = `Preparing page ${page.toLocaleString('en')} of ${pageCount.toLocaleString('en')}`;

  return (
    <div className={cn(classes.message, classes.printing)}>
      <span>{label}</span>
      <progress aria-label={label} max={pageCount} value={page} />
      <button onClick={stop} title="Stop (Esc)" type="button">
        Stop
      </button>
      <CursorDelayedLoader />
    </div>
  );
};
