import cn from 'classnames';
import { type FunctionComponent, type JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';

import { type Selection } from '@/apps/CodeEditor/interfaces/Selection';

import { getLineNumber } from '../../utils/getLineNumber';
import { getTextWidth } from '../../utils/getTextWidth';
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
  const lineNumbers = useMemo(
    () => computeLineNumbers(code, selection, editorWidth),
    [code, editorWidth, selection],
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

function computeLineNumbers(
  code: string,
  selection: Selection,
  editorWidth: number,
): JSX.Element[] {
  const activeLine = getLineNumber(code, selection[0]) + 1;
  const lines = code.split('\n');
  const numbers: JSX.Element[] = [];

  for (let lineNumber = 1; lineNumber <= lines.length; lineNumber++) {
    const lineWidth = getTextWidth(
      lines[lineNumber - 1],
      `13px 'JetBrainsMono'`,
    );
    const lineHeight = editorWidth > 0 ? Math.ceil(lineWidth / editorWidth) : 1;

    numbers.push(
      lineNumber === activeLine ? (
        <span className={classes.activeLine} key={`${lineNumber}-current`}>
          {lineNumber}
        </span>
      ) : (
        <span key={lineNumber}>{lineNumber}</span>
      ),
      ...Array.from({ length: lineHeight - 1 }, (_, i) => (
        <span key={`${lineNumber}-empty-${i}`}> </span>
      )),
    );
  }
  return numbers;
}
