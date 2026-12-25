import { type FunctionComponent } from 'preact';

import { type CodePosition } from '../../../../../interfaces/CodePosition';
import classes from '../Logs.module.css';

export type ErrorLineProps = {
  /** File of the position, which is a link only if it is known. */
  fileName?: string;
  line: string;
  onShowPosition: (position: CodePosition) => void;
};

/** Line of an error, its position in the code of the user being a link. */
export const ErrorLine: FunctionComponent<ErrorLineProps> = ({
  fileName,
  line: text,
  onShowPosition,
}) => {
  const [, start, label, line, column] =
    text.match(/^( {4}at )(line (\d+), column (\d+))$/) ?? [];

  return fileName !== undefined && label ? (
    <div>
      {start}
      <button
        className={classes.position}
        onClick={() =>
          onShowPosition({
            column: Number(column),
            fileName,
            line: Number(line),
          })
        }
        type="button"
      >
        {label}
      </button>
    </div>
  ) : (
    <div>{text}</div>
  );
};
