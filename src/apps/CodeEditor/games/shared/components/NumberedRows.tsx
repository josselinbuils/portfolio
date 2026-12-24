import cn from 'classnames';
import { type ComponentChildren, type FunctionComponent } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

import classes from './NumberedRows.module.css';

export type NumberedRowsProps = {
  activeIndex: number;
  className?: string;
  label: string;
  onSelect: (index: number) => void;
  rows?: ComponentChildren[];
};

/** Rows numbered as the lines of the editor, the active one kept visible. */
export const NumberedRows: FunctionComponent<NumberedRowsProps> = ({
  activeIndex,
  className,
  label,
  onSelect,
  rows = [],
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const rowCount = rows.length;

  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.children[activeIndex] as HTMLElement | undefined;

    if (!list || !row) {
      return;
    }
    const bottom = row.offsetTop + row.offsetHeight - list.clientHeight;
    list.scrollTop = Math.min(Math.max(list.scrollTop, bottom), row.offsetTop);
  }, [activeIndex, rowCount]);

  return (
    <div
      aria-label={label}
      className={cn(classes.numberedRows, className)}
      ref={listRef}
      role="group"
    >
      {rows.map((row, index) => (
        <button
          aria-current={index === activeIndex}
          className={cn(classes.row, {
            [classes.active]: index === activeIndex,
          })}
          // Rows are never reordered
          // oxlint-disable-next-line react/no-array-index-key
          key={index}
          onClick={() => onSelect(index)}
          type="button"
        >
          <span className={classes.number}>{index + 1}</span>
          <span className={classes.content}>{row}</span>
        </button>
      ))}
    </div>
  );
};
