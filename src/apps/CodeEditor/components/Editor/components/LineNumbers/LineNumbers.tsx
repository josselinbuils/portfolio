import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';

import { type Selection } from '@/apps/CodeEditor/interfaces/Selection';

import { getLineNumber } from '../../utils/getLineNumber';
import classes from './LineNumbers.module.css';

export type LineNumbersProps = {
  className?: string;
  code: string;
  editorWidth: number;
  scrollTop: number;
  selection: Selection;
};

export const LineNumbers: FunctionComponent<LineNumbersProps> = ({
  className,
  code,
  editorWidth,
  scrollTop,
  selection,
}) => {
  const activeIndex = getLineNumber(code, selection[0]);
  const lineNumbers = useMemo(
    () =>
      code.split('\n').map((line, index) => (
        <div
          className={cn({ [classes.activeLine]: index === activeIndex })}
          // Lines are only known by their number
          // oxlint-disable-next-line react/no-array-index-key
          key={index}
        >
          {index + 1}
          <div className={classes.text} style={{ width: editorWidth }}>
            {line}
          </div>
        </div>
      )),
    [activeIndex, code, editorWidth],
  );
  const lineNumbersElementRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (lineNumbersElementRef.current !== null) {
      lineNumbersElementRef.current.scrollTop = scrollTop;
    }
  }, [scrollTop]);

  return (
    <div
      className={cn(classes.lineNumbers, className)}
      ref={lineNumbersElementRef}
    >
      {lineNumbers}
    </div>
  );
};
