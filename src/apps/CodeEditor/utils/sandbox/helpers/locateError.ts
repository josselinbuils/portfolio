const BASE_64_DIGITS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const SOURCE_MAP_REGEX =
  /\/\/# sourceMappingURL=data:application\/json;base64,(\S+)\s*$/;

type CodePosition = { column: number; line: number };

/**
 * Replaces the position in the executed code by the one in the code of the
 * user, thanks to the source map that ends the executed code, if any.
 */
export function locateError(message: string, executedCode: string): string {
  return message.replace(/\n {4}at (\d+):(\d+)/, (_, line, column) => {
    const position = getSourcePosition(executedCode, {
      column: Number(column),
      line: Number(line),
    });
    return `\n    at line ${position.line}, column ${position.column}`;
  });
}

/** Reads a segment of a source map: numbers of 5 bits by digit, lowest first. */
function decodeSegment(segment: string): number[] {
  const numbers: number[] = [];
  let shift = 0;
  let value = 0;

  for (const digit of segment) {
    const bits = BASE_64_DIGITS.indexOf(digit);
    value |= (bits & 31) << shift;
    shift += 5;

    // The highest bit tells if the number goes on, its lowest one is its sign
    if (bits < 32) {
      numbers.push(value & 1 ? -(value >> 1) : value >> 1);
      shift = 0;
      value = 0;
    }
  }
  return numbers;
}

function getSourcePosition(
  executedCode: string,
  executed: CodePosition,
): CodePosition {
  const sourceMap = executedCode.match(SOURCE_MAP_REGEX)?.[1];

  if (sourceMap === undefined) {
    return executed;
  }
  const { mappings } = JSON.parse(atob(sourceMap)) as { mappings: string };
  let position = executed;
  // Every number is relative to the previous one
  let column = 1;
  let line = 1;

  for (const [index, segments] of mappings
    .split(';')
    .slice(0, executed.line)
    .entries()) {
    let executedColumn = 1;

    for (const segment of segments.split(',')) {
      const [columnShift = 0, , sourceLineShift = 0, sourceColumnShift = 0] =
        decodeSegment(segment);

      executedColumn += columnShift;
      line += sourceLineShift;
      column += sourceColumnShift;

      if (index === executed.line - 1 && executedColumn <= executed.column) {
        position = { column, line };
      }
    }
  }
  return position;
}
